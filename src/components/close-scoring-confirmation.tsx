import { Button, Modal, ScrollView, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import {
  missingSheets,
  type ContestantProgress,
  type JudgeProgress,
  type ScoreCompleteness,
} from "@/lib/score-completeness";

// What the organizer is shown before the close is written. Checking the rows
// takes a round trip, and a failed check must not block the close (ADR 0005:
// closing from an incomplete state is the organizer's call).
export type CloseScoringCheck =
  | { kind: "checking" }
  | { kind: "ready"; completeness: ScoreCompleteness }
  | { kind: "failed"; reason: string };

type Props = {
  check: CloseScoringCheck;
  closing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function CloseScoringConfirmation({
  check,
  closing,
  onCancel,
  onConfirm,
}: Props) {
  const theme = useTheme();
  const complete = check.kind === "ready" && check.completeness.isComplete;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={closing ? undefined : onCancel}
    >
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.background }]}>
          <ThemedText type="smallBold" style={styles.heading}>
            Close scoring?
          </ThemedText>
          <ScrollView contentContainerStyle={styles.body}>
            {check.kind === "checking" ? (
              <ThemedText type="small" themeColor="textSecondary">
                Checking what has been scored...
              </ThemedText>
            ) : null}

            {check.kind === "failed" ? (
              <ThemedText type="small">
                Could not check what has been scored. {check.reason} You can
                still close scoring, or cancel and try again.
              </ThemedText>
            ) : null}

            {check.kind === "ready" ? (
              <Completeness completeness={check.completeness} />
            ) : null}

            <ThemedText type="small" themeColor="textSecondary">
              Closing stops your judges from entering or changing scores. It
              does not hide anything, and you can reopen scoring later.
            </ThemedText>
          </ScrollView>
          <View style={styles.actions}>
            <Button title="Cancel" onPress={onCancel} disabled={closing} />
            <Button
              title={complete ? "Close scoring" : "Close scoring anyway"}
              onPress={onConfirm}
              disabled={closing || check.kind === "checking"}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Completeness({ completeness }: { completeness: ScoreCompleteness }) {
  const {
    completeSheets,
    expectedSheets,
    contestantCount,
    claimedJudgeCount,
    unclaimedJudgeCount,
    criteriaCount,
    isComplete,
  } = completeness;

  const judgesBehind = completeness.judges.filter(
    (judge) => missingSheets(judge) > 0,
  );
  const contestantsBehind = completeness.contestants.filter(
    (contestant) => missingSheets(contestant) > 0,
  );
  const scorable = criteriaCount > 0 && expectedSheets > 0;

  return (
    <>
      <ThemedText type="small">
        {scorable
          ? `${completeSheets} of ${expectedSheets} ${sheets(expectedSheets)} complete.`
          : nothingToScore(completeness)}
      </ThemedText>

      {scorable ? (
        <ThemedText type="small" themeColor="textSecondary">
          A sheet is one judge&apos;s scores for one contestant, and counts only
          when {criteriaPhrase(criteriaCount)}.
        </ThemedText>
      ) : null}

      {isComplete ? (
        <ThemedText type="small">
          Every judge who joined has scored every contestant on every criterion.
        </ThemedText>
      ) : null}

      {judgesBehind.length > 0 ? (
        <>
          <ThemedText type="smallBold">Judges not finished</ThemedText>
          {judgesBehind.map((judge) => (
            <ThemedText key={judge.id} type="small">
              {judge.name}:{" "}
              {missingBreakdown(
                judge,
                contestantCount,
                "contestants not fully scored",
              )}
            </ThemedText>
          ))}
        </>
      ) : null}

      {contestantsBehind.length > 0 ? (
        <>
          <ThemedText type="smallBold">Contestants not fully scored</ThemedText>
          {contestantsBehind.map((contestant) => (
            <ThemedText key={contestant.id} type="small">
              {contestant.name}:{" "}
              {missingBreakdown(
                contestant,
                claimedJudgeCount,
                "judges' sheets missing",
              )}
            </ThemedText>
          ))}
        </>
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

// A sheet with some criteria filled in is still missing (ADR 0005), so it is
// counted with the untouched ones — and named, because a half-filled sheet
// looks finished to the judge who left it.
function missingBreakdown(
  progress: JudgeProgress | ContestantProgress,
  expected: number,
  of: string,
): string {
  const missing = missingSheets(progress);
  const partly =
    progress.partial > 0 ? `, ${progress.partial} of them part-scored` : "";
  return `${missing} of ${expected} ${of}${partly}`;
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
  backdrop: {
    flex: 1,
    justifyContent: "center",
    padding: Spacing.four,
    // Dimming is not a theme color: it darkens whatever is behind the card.
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  card: {
    borderRadius: 12,
    padding: Spacing.four,
    gap: Spacing.three,
    maxHeight: "80%",
  },
  heading: { fontSize: 20, lineHeight: 28 },
  body: { gap: Spacing.two },
  actions: { gap: Spacing.two },
});
