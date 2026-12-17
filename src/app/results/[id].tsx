import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { formatGap, separationOf, type Separation } from "@/lib/result-gap";
import { formatResultNumber } from "@/lib/result-number";
import {
  eventResults,
  type EventResults,
  type Placing,
  type ResultRow,
  type ScoreRow,
} from "@/lib/results";
import { type ScoreCompleteness } from "@/lib/score-completeness";
import {
  closedAtLabel,
  scoringWindowOf,
  type ScoringWindow,
} from "@/lib/scoring-window";
import { supabase } from "@/lib/supabase";
import { tieBreakOf } from "@/lib/tie-break";

// What the organizer is looking at. A ranking that has not loaded is not an
// empty ranking, and an event this organizer does not own is not an event with
// no contestants, so both are states of their own.
type ResultsState =
  | { kind: "loading" }
  | { kind: "failed"; reason: string }
  | { kind: "missing" }
  | {
      kind: "ready";
      eventName: string;
      scoring: ScoringWindow;
      results: EventResults;
    };

export default function ResultsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [state, setState] = useState<ResultsState>({ kind: "loading" });

  const load = useCallback(async () => {
    // Only events this organizer owns are readable: row-level security
    // restricts `events` to `owner_id = auth.uid()`, so another organizer's
    // event id comes back as no row rather than as their results.
    const event = await supabase
      .from("events")
      .select("name, scoring_closed_at, tie_break_criterion_id")
      .eq("id", id)
      .maybeSingle();
    if (event.error) {
      setState({ kind: "failed", reason: event.error.message });
      return;
    }
    if (!event.data) {
      setState({ kind: "missing" });
      return;
    }

    const [judges, contestants, criteria] = await Promise.all([
      supabase
        .from("judges")
        .select("id, name, user_id")
        .eq("event_id", id)
        .order("name"),
      // Ordered explicitly, because the order contestants arrive in is the
      // order they appear in within a shared rank, and a query without `order`
      // guarantees none. Name ascending, with the id settling two identical
      // names, so the screen reads the same way on every load.
      supabase
        .from("contestants")
        .select("id, name")
        .eq("event_id", id)
        .order("name")
        .order("id"),
      supabase
        .from("criteria")
        .select("id, weight, max")
        .eq("event_id", id)
        .order("name"),
    ]);

    const loadError =
      judges.error?.message ??
      contestants.error?.message ??
      criteria.error?.message;
    if (loadError) {
      setState({ kind: "failed", reason: loadError });
      return;
    }

    const contestantRows = contestants.data ?? [];
    // `scores` has no event column, so the rows are read by contestant.
    let scores: ScoreRow[] = [];
    if (contestantRows.length > 0) {
      const { data, error } = await supabase
        .from("scores")
        .select("judge_id, contestant_id, criterion_id, score")
        .in(
          "contestant_id",
          contestantRows.map((contestant) => contestant.id),
        );
      if (error) {
        setState({ kind: "failed", reason: error.message });
        return;
      }
      scores = data ?? [];
    }

    setState({
      kind: "ready",
      eventName: event.data.name,
      scoring: scoringWindowOf(event.data.scoring_closed_at),
      results: eventResults({
        judges: judges.data ?? [],
        contestants: contestantRows,
        criteria: criteria.data ?? [],
        scores,
        // The criterion the organizer declared settles a tie (ADR 0006). Read
        // from the event row that is in hand, so the ranking is only ever
        // assembled from a loaded event — never from "no tie-break declared"
        // standing in for one that has not arrived.
        tieBreak: tieBreakOf(event.data.tie_break_criterion_id),
      }),
    });
  }, [id]);

  // Read again on focus: a judge may have entered a score, or the organizer may
  // have closed scoring, since the screen was last open.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen
        options={{
          title: state.kind === "ready" ? state.eventName : "Results",
        }}
      />
      <ThemedText type="subtitle">Results</ThemedText>

      {state.kind === "loading" ? (
        <ThemedText type="small" themeColor="textSecondary">
          Working out the results...
        </ThemedText>
      ) : null}

      {state.kind === "failed" ? (
        <ThemedText type="smallBold">
          Could not load the results. {state.reason}
        </ThemedText>
      ) : null}

      {state.kind === "missing" ? (
        <ThemedText type="smallBold">
          We could not find this event. You only see results for events you own.
        </ThemedText>
      ) : null}

      {state.kind === "ready" ? (
        <>
          <ThemedText type="small">{finalityLine(state.scoring)}</ThemedText>
          <Completeness
            completeness={state.results.completeness}
            scoring={state.scoring}
          />
          {state.results.rows.map((row, index) => (
            // The row above is what a gap is measured against, so each
            // placement is handed the one printed immediately before it.
            <Placement
              key={row.id}
              row={row}
              ahead={state.results.rows[index - 1]}
            />
          ))}
          {state.results.rows.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              This event has no contestants yet.
            </ThemedText>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

// One contestant's place. The total is the only result number on this screen,
// and it is rounded for display only — two decimal places, the same rule
// everywhere a number appears (ADR 0007 part A). The gap below it is not a
// result number and does not obey that rule; `separationOf` decides whether
// there is one to state at all, and `ahead` is the contestant printed above.
function Placement({ row, ahead }: { row: ResultRow; ahead?: ResultRow }) {
  const theme = useTheme();
  const separation = ahead
    ? separationLine(separationOf(ahead.placing, row.placing), ahead.name)
    : null;

  return (
    <View
      style={[styles.placement, { backgroundColor: theme.backgroundElement }]}
    >
      <ThemedText type="smallBold">{row.name}</ThemedText>
      <ThemedText style={styles.total}>
        {row.placing.kind === "ranked"
          ? formatResultNumber(row.placing.score)
          : "Not scored yet"}
      </ThemedText>
      <ThemedText type="small">{placeLine(row.placing)}</ThemedText>
      {separation ? <ThemedText type="small">{separation}</ThemedText> : null}
      <ThemedText type="small" themeColor="textSecondary">
        {sheetLine(row)}
      </ThemedText>
    </View>
  );
}

// How far scoring got, counted from which score rows exist and never from a
// score value (ADR 0005). It is shown whether scoring is open or closed.
function Completeness({
  completeness,
  scoring,
}: {
  completeness: ScoreCompleteness;
  scoring: ScoringWindow;
}) {
  const {
    completeSheets,
    expectedSheets,
    criteriaCount,
    unclaimedJudgeCount,
    isComplete,
  } = completeness;
  const scorable = criteriaCount > 0 && expectedSheets > 0;

  return (
    <>
      <ThemedText type="small">
        {scorable
          ? `${completeSheets} of ${expectedSheets} ${sheets(expectedSheets)} complete and counted.`
          : nothingToScore(completeness)}
      </ThemedText>

      {scorable && !isComplete ? (
        <ThemedText type="small" themeColor="textSecondary">
          A sheet counts only when {criteriaPhrase(criteriaCount)}. Anything
          less is left out of the contestant&apos;s average and counted as
          missing.
        </ThemedText>
      ) : null}

      {scoring.kind === "closed" && scorable && !isComplete ? (
        // "Final" and "8 of 10 sheets" sit on screen together by design
        // (ADR 0005 option 4), so say what each one means.
        <ThemedText type="small" themeColor="textSecondary">
          Final means judging has ended, not that every sheet was finished.
          Reopen scoring from the event if a judge still has one to finish.
        </ThemedText>
      ) : null}

      {unclaimedJudgeCount > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {unclaimedJudgeCount === 1
            ? "1 judge has not joined yet"
            : `${unclaimedJudgeCount} judges have not joined yet`}
          , so no sheet is expected from them.
        </ThemedText>
      ) : null}
    </>
  );
}

function finalityLine(scoring: ScoringWindow): string {
  switch (scoring.kind) {
    case "closed":
      return `Scoring closed on ${closedAtLabel(scoring.closedAt)}, so these results are final.`;
    case "open":
      return "Scoring is still open, so these results can still change.";
    default:
      return "Checking whether scoring is still open...";
  }
}

// A shared rank is read from the `tied` flag and from nothing else. It means
// another contestant holds this rank — not that another contestant has the
// same total, and never that two printed totals look the same.
function placeLine(placing: Placing): string {
  if (placing.kind === "unscored") {
    return "No complete scoresheet yet, so there is no total to place.";
  }
  return placing.tied ? `Rank ${placing.rank} — tied` : `Rank ${placing.rank}`;
}

// Why this contestant sits below the one above when both totals print the same
// number — the gap that separated them, at the precision it was decided on
// (ADR 0007). There is nothing to say for an ordinary pair, and nothing to say
// for a shared rank either: that reads as tied, on the line above.
function separationLine(
  separation: Separation,
  aheadName: string,
): string | null {
  switch (separation.kind) {
    case "gap":
      return `${aheadName} is ahead by ${formatGap(separation.gap)}.`;
    case "tieBreak":
      return `${aheadName} is ahead on the tie-break criterion, not on the total.`;
    default:
      return null;
  }
}

function sheetLine(row: ResultRow): string {
  const expected = row.countedSheets + row.missingSheets;
  if (expected === 0) {
    return "No judge has joined yet, so no sheet is expected.";
  }
  const whose = expected === 1 ? "judge's sheet" : "judges' sheets";
  const counted = `${row.countedSheets} of ${expected} ${whose} counted.`;
  return row.missingSheets === 0
    ? counted
    : `${counted} ${row.missingSheets} missing.`;
}

// With no criteria, no judge or no contestant there is no sheet to be missing,
// which is not the same as everything being scored.
function nothingToScore(completeness: ScoreCompleteness): string {
  if (completeness.criteriaCount === 0) {
    return "This event has no criteria, so nothing can be scored.";
  }
  if (completeness.claimedJudgeCount === 0) {
    return "No judge has joined this event, so nothing has been scored.";
  }
  return "This event has no contestants, so nothing has been scored.";
}

function sheets(count: number): string {
  return count === 1 ? "scoresheet is" : "scoresheets are";
}

function criteriaPhrase(count: number): string {
  return count === 1
    ? "the event's one criterion is scored"
    : `all ${count} criteria are scored`;
}

const styles = StyleSheet.create({
  container: { padding: Spacing.four, gap: Spacing.three },
  placement: {
    borderRadius: 8,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  // Big enough to read at arm's length while reading placements out.
  total: { fontSize: 32, lineHeight: 40, fontWeight: 600 },
});
