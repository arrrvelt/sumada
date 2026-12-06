import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { parseScoreInput } from "@/lib/score-input";
import {
  canWriteScores,
  ScoringWindow,
  scoringWindowOf,
  UNKNOWN_SCORING_WINDOW,
} from "@/lib/scoring-window";
import { supabase } from "@/lib/supabase";

type CriterionRow = { id: string; name: string; weight: number; max: number };

// What the judge is told about one criterion's score right now.
type SaveState =
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "invalid"; reason: string }
  | { kind: "failed"; reason: string };

// A write waiting to go to Supabase. A null score means the judge cleared the
// box, which deletes the row: "not scored" is the absence of a row (ADR 0002).
type PendingWrite = { criterion: CriterionRow; score: number | null };

// Scores autosave (ADR 0003), so a short pause lets the judge finish typing
// "8.5" before anything is written or complained about.
const AUTOSAVE_DELAY_MS = 500;

export default function ScoresheetScreen() {
  const { contestantId } = useLocalSearchParams<{ contestantId: string }>();
  const [contestantName, setContestantName] = useState("");
  const [criteria, setCriteria] = useState<CriterionRow[]>([]);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [saveStates, setSaveStates] = useState<Record<string, SaveState>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scoring, setScoring] = useState<ScoringWindow>(UNKNOWN_SCORING_WINDOW);
  const theme = useTheme();

  const judgeId = useRef<string | null>(null);
  const eventId = useRef<string | null>(null);
  const pending = useRef<Record<string, PendingWrite>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // One write at a time per criterion, so two quick edits cannot land out of order.
  const writes = useRef<Record<string, Promise<void>>>({});
  // The writing paths run outside React's render, so they read the close state
  // from a ref rather than from the state the screen renders.
  const scoringRef = useRef<ScoringWindow>(UNKNOWN_SCORING_WINDOW);

  const setSaveState = useCallback((criterionId: string, state: SaveState) => {
    setSaveStates((previous) => ({ ...previous, [criterionId]: state }));
  }, []);

  const clearSaveState = useCallback((criterionId: string) => {
    setSaveStates((previous) => {
      const next = { ...previous };
      delete next[criterionId];
      return next;
    });
  }, []);

  const discardPending = useCallback(() => {
    for (const criterionId of Object.keys(timers.current)) {
      clearTimeout(timers.current[criterionId]);
      delete timers.current[criterionId];
    }
    for (const criterionId of Object.keys(pending.current)) {
      delete pending.current[criterionId];
    }
  }, []);

  const loadStoredScores = useCallback(
    async (judge: string) => {
      const { data, error } = await supabase
        .from("scores")
        .select("criterion_id, score")
        .eq("judge_id", judge)
        .eq("contestant_id", contestantId);
      if (error) {
        return { entered: null, error: error.message };
      }
      const entered: Record<string, string> = {};
      for (const row of data ?? []) {
        entered[row.criterion_id] = String(row.score);
      }
      return { entered, error: null };
    },
    [contestantId],
  );

  // Re-reads whether the organizer has closed scoring. Closing is enforced by
  // the database, so this is how the screen learns that an attempted write was
  // refused for that reason rather than for a bad one.
  const refreshScoring = useCallback(async (): Promise<ScoringWindow> => {
    const event = eventId.current;
    const judge = judgeId.current;
    if (!event) {
      return scoringRef.current;
    }

    const { data, error } = await supabase
      .from("events")
      .select("scoring_closed_at")
      .eq("id", event)
      .maybeSingle();
    if (error || !data) {
      return scoringRef.current;
    }

    const next = scoringWindowOf(data.scoring_closed_at);
    scoringRef.current = next;
    setScoring(next);
    if (canWriteScores(next)) {
      return next;
    }

    // Nothing queued may be written now, and the boxes have to show what is
    // stored rather than what the judge had typed but never saved.
    discardPending();
    setSaveStates({});
    if (judge) {
      const stored = await loadStoredScores(judge);
      if (stored.entered) {
        setInputs(stored.entered);
      }
    }
    return next;
  }, [discardPending, loadStoredScores]);

  const reportFailure = useCallback(
    async (criterion: CriterionRow, reason: string) => {
      // A close is the one failure the judge cannot act on, so the screen
      // switches to its read-only state instead of asking for the score again.
      if (!canWriteScores(await refreshScoring())) {
        return;
      }
      setSaveState(criterion.id, { kind: "failed", reason });
      Alert.alert(`${criterion.name} was not saved`, reason);
    },
    [refreshScoring, setSaveState],
  );

  const save = useCallback(
    async ({ criterion, score }: PendingWrite) => {
      const judge = judgeId.current;
      if (!judge) {
        setSaveState(criterion.id, {
          kind: "failed",
          reason: "Your judge info has not loaded.",
        });
        return;
      }

      // A write the database is already known to refuse is never attempted, so
      // a score entered just before a close cannot land after it.
      if (!canWriteScores(scoringRef.current)) {
        return;
      }

      if (score === null) {
        const { data, error } = await supabase
          .from("scores")
          .delete()
          .eq("judge_id", judge)
          .eq("contestant_id", contestantId)
          .eq("criterion_id", criterion.id)
          .select("criterion_id");

        if (error) {
          await reportFailure(criterion, error.message);
          return;
        }
        // Deleting nothing is either a box that was never scored or a close the
        // database refused silently, so confirm which before saying it is gone.
        if (
          (data ?? []).length === 0 &&
          !canWriteScores(await refreshScoring())
        ) {
          return;
        }
        clearSaveState(criterion.id);
        return;
      }

      const { error } = await supabase.from("scores").upsert(
        {
          judge_id: judge,
          contestant_id: contestantId,
          criterion_id: criterion.id,
          score,
        },
        { onConflict: "judge_id,contestant_id,criterion_id" },
      );

      if (error) {
        await reportFailure(criterion, error.message);
        return;
      }
      setSaveState(criterion.id, { kind: "saved" });
    },
    [contestantId, setSaveState, clearSaveState, refreshScoring, reportFailure],
  );

  const flush = useCallback(
    (criterionId: string) => {
      const write = pending.current[criterionId];
      clearTimeout(timers.current[criterionId]);
      delete timers.current[criterionId];
      delete pending.current[criterionId];
      if (!write) return;

      writes.current[criterionId] = (
        writes.current[criterionId] ?? Promise.resolve()
      ).then(() => save(write));
    },
    [save],
  );

  const handleChange = useCallback(
    (criterion: CriterionRow, text: string) => {
      setInputs((previous) => ({ ...previous, [criterion.id]: text }));

      const parsed = parseScoreInput(text, criterion.max);
      if (parsed.kind === "invalid") {
        // Nothing is written, so the last saved score stands.
        clearTimeout(timers.current[criterion.id]);
        delete timers.current[criterion.id];
        delete pending.current[criterion.id];
        setSaveState(criterion.id, { kind: "invalid", reason: parsed.reason });
        return;
      }

      pending.current[criterion.id] = {
        criterion,
        score: parsed.kind === "valid" ? parsed.value : null,
      };
      setSaveState(criterion.id, { kind: "saving" });
      clearTimeout(timers.current[criterion.id]);
      timers.current[criterion.id] = setTimeout(
        () => flush(criterion.id),
        AUTOSAVE_DELAY_MS,
      );
    },
    [flush, setSaveState],
  );

  // Leaving the screen must not drop a score the judge entered a moment ago.
  // The queue object itself never changes, so reading it in the cleanup is safe.
  useEffect(() => {
    const queued = pending.current;
    return () => {
      for (const criterionId of Object.keys(queued)) {
        flush(criterionId);
      }
    };
  }, [flush]);

  useEffect(() => {
    async function load() {
      const { data: judge, error: judgeError } = await supabase
        .from("judges")
        .select("id, event_id")
        .maybeSingle();
      if (judgeError) {
        setLoadError(judgeError.message);
        Alert.alert("Could not load your judge info", judgeError.message);
        return;
      }
      if (!judge) {
        setLoadError("We could not find your judge account.");
        return;
      }
      judgeId.current = judge.id;
      eventId.current = judge.event_id;

      const [contestant, event, eventCriteria, existingScores] =
        await Promise.all([
          supabase
            .from("contestants")
            .select("name")
            .eq("id", contestantId)
            .maybeSingle(),
          supabase
            .from("events")
            .select("scoring_closed_at")
            .eq("id", judge.event_id)
            .maybeSingle(),
          supabase
            .from("criteria")
            .select("id, name, weight, max")
            .eq("event_id", judge.event_id)
            .order("name"),
          loadStoredScores(judge.id),
        ]);

      const error =
        contestant.error?.message ??
        event.error?.message ??
        eventCriteria.error?.message ??
        existingScores.error;
      if (error) {
        setLoadError(error);
        Alert.alert("Could not load the scoresheet", error);
        return;
      }

      // The close state is set in the same commit as the criteria, so the
      // read-only state renders before any input could be offered.
      const loaded = scoringWindowOf(event.data?.scoring_closed_at);
      scoringRef.current = loaded;
      setScoring(loaded);
      setContestantName(contestant.data?.name ?? "");
      setCriteria(eventCriteria.data ?? []);

      const entered = existingScores.entered ?? {};
      setInputs((previous) =>
        // Anything the judge managed to type while this loaded wins — unless
        // scoring is closed, where only what is stored may be shown.
        canWriteScores(loaded) ? { ...entered, ...previous } : entered,
      );
    }

    load();
  }, [contestantId, loadStoredScores]);

  const editable = canWriteScores(scoring);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: contestantName || "Scoresheet" }} />
      <ThemedText type="subtitle">{contestantName}</ThemedText>
      {scoring.kind === "closed" ? (
        <ThemedText type="smallBold">
          Scoring for this event has closed. You can still see the scores you
          entered, but they can no longer be changed.
        </ThemedText>
      ) : null}
      {editable ? (
        <ThemedText type="small" themeColor="textSecondary">
          Scores save as you enter them. Each one runs from 0 to the criterion
          maximum, with one decimal place at most. Clear a box to take a score
          back.
        </ThemedText>
      ) : null}

      {loadError ? (
        <ThemedText type="smallBold">
          Could not load the scoresheet. {loadError}
        </ThemedText>
      ) : null}

      {criteria.map((criterion) => {
        const state = saveStates[criterion.id];
        const message = saveMessage(state);
        const isProblem = state?.kind === "invalid" || state?.kind === "failed";

        return (
          <View
            key={criterion.id}
            style={[
              styles.criterion,
              { backgroundColor: theme.backgroundElement },
            ]}
          >
            <ThemedText type="smallBold">{criterion.name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {criterion.weight}% of the total, out of {criterion.max}
            </ThemedText>
            {editable ? (
              <>
                <TextInput
                  style={[
                    styles.input,
                    {
                      color: theme.text,
                      backgroundColor: theme.background,
                      borderColor: theme.backgroundSelected,
                    },
                  ]}
                  keyboardType="decimal-pad"
                  placeholder={`0 to ${criterion.max}`}
                  placeholderTextColor={theme.textSecondary}
                  value={inputs[criterion.id] ?? ""}
                  onChangeText={(text) => handleChange(criterion, text)}
                  onEndEditing={() => flush(criterion.id)}
                />
                {message ? (
                  <ThemedText
                    type={isProblem ? "smallBold" : "small"}
                    themeColor={isProblem ? "text" : "textSecondary"}
                  >
                    {message}
                  </ThemedText>
                ) : null}
              </>
            ) : (
              <ThemedText style={styles.readOnlyScore}>
                {inputs[criterion.id] ?? "Not scored"}
              </ThemedText>
            )}
          </View>
        );
      })}

      {criteria.length === 0 && !loadError ? (
        <ThemedText type="small" themeColor="textSecondary">
          This event has no criteria yet.
        </ThemedText>
      ) : null}

      <Button title="Back to contestants" onPress={() => router.back()} />
    </ScrollView>
  );
}

function saveMessage(state: SaveState | undefined): string | null {
  switch (state?.kind) {
    case "saving":
      return "Saving...";
    case "saved":
      return "Saved";
    case "invalid":
      return `Not saved. ${state.reason}`;
    case "failed":
      return `Not saved. ${state.reason} Change the score to try again.`;
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  container: { padding: Spacing.four, gap: Spacing.three },
  criterion: {
    borderRadius: 8,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: Spacing.three,
    fontSize: 20,
  },
  // Matches the size of the box it replaces once scoring has closed.
  readOnlyScore: { fontSize: 20, lineHeight: 28 },
});
