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
  const theme = useTheme();

  const judgeId = useRef<string | null>(null);
  const pending = useRef<Record<string, PendingWrite>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // One write at a time per criterion, so two quick edits cannot land out of order.
  const writes = useRef<Record<string, Promise<void>>>({});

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

  const save = useCallback(
    async ({ criterion, score }: PendingWrite) => {
      const id = judgeId.current;
      if (!id) {
        setSaveState(criterion.id, {
          kind: "failed",
          reason: "Your judge info has not loaded.",
        });
        return;
      }

      const { error } =
        score === null
          ? await supabase
              .from("scores")
              .delete()
              .eq("judge_id", id)
              .eq("contestant_id", contestantId)
              .eq("criterion_id", criterion.id)
          : await supabase.from("scores").upsert(
              {
                judge_id: id,
                contestant_id: contestantId,
                criterion_id: criterion.id,
                score,
              },
              { onConflict: "judge_id,contestant_id,criterion_id" },
            );

      if (error) {
        setSaveState(criterion.id, { kind: "failed", reason: error.message });
        Alert.alert(`${criterion.name} was not saved`, error.message);
        return;
      }

      if (score === null) {
        clearSaveState(criterion.id);
      } else {
        setSaveState(criterion.id, { kind: "saved" });
      }
    },
    [contestantId, setSaveState, clearSaveState],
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

      const [contestant, eventCriteria, existingScores] = await Promise.all([
        supabase
          .from("contestants")
          .select("name")
          .eq("id", contestantId)
          .maybeSingle(),
        supabase
          .from("criteria")
          .select("id, name, weight, max")
          .eq("event_id", judge.event_id)
          .order("name"),
        supabase
          .from("scores")
          .select("criterion_id, score")
          .eq("judge_id", judge.id)
          .eq("contestant_id", contestantId),
      ]);

      const error =
        contestant.error?.message ??
        eventCriteria.error?.message ??
        existingScores.error?.message;
      if (error) {
        setLoadError(error);
        Alert.alert("Could not load the scoresheet", error);
        return;
      }

      setContestantName(contestant.data?.name ?? "");
      setCriteria(eventCriteria.data ?? []);

      const entered: Record<string, string> = {};
      for (const row of existingScores.data ?? []) {
        entered[row.criterion_id] = String(row.score);
      }
      // Anything the judge managed to type while this loaded wins.
      setInputs((previous) => ({ ...entered, ...previous }));
    }

    load();
  }, [contestantId]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: contestantName || "Scoresheet" }} />
      <ThemedText type="subtitle">{contestantName}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Scores save as you enter them. Each one runs from 0 to the criterion
        maximum, with one decimal place at most. Clear a box to take a score
        back.
      </ThemedText>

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
});
