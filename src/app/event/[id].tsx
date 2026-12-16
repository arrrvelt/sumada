import {
  router,
  Stack,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";
import { useCallback, useState } from "react";
import {
  Alert,
  Button,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
} from "react-native";

import {
  CloseScoringCheck,
  CloseScoringConfirmation,
} from "@/components/close-scoring-confirmation";
import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { generateRoomCode } from "@/lib/room-code";
import { scoreCompleteness, ScoreRowRef } from "@/lib/score-completeness";
import {
  closedAtLabel,
  ScoringWindow,
  scoringWindowOf,
  UNKNOWN_SCORING_WINDOW,
} from "@/lib/scoring-window";
import { supabase } from "@/lib/supabase";
import {
  isDeclaredCriterion,
  isNoTieBreakDeclared,
  TieBreak,
  tieBreakOf,
  UNKNOWN_TIE_BREAK,
} from "@/lib/tie-break";

type ContestantRow = { id: string; name: string };
type CriterionRow = { id: string; name: string; weight: number; max: number };
type JudgeRow = {
  id: string;
  name: string;
  join_code: string;
  user_id: string | null;
};

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [eventName, setEventName] = useState("");
  const [contestants, setContestants] = useState<ContestantRow[]>([]);
  const [newContestant, setNewContestant] = useState("");
  const [criteria, setCriteria] = useState<CriterionRow[]>([]);
  const [newCriterion, setNewCriterion] = useState("");
  const [newWeight, setNewWeight] = useState("");
  const [newMax, setNewMax] = useState("");
  const [judges, setJudges] = useState<JudgeRow[]>([]);
  const [newJudge, setNewJudge] = useState("");
  const [scoring, setScoring] = useState<ScoringWindow>(UNKNOWN_SCORING_WINDOW);
  const [changingScoring, setChangingScoring] = useState(false);
  // Non-null while the organizer is being asked to confirm a close.
  const [closeCheck, setCloseCheck] = useState<CloseScoringCheck | null>(null);
  const [tieBreak, setTieBreak] = useState<TieBreak>(UNKNOWN_TIE_BREAK);
  const [changingTieBreak, setChangingTieBreak] = useState(false);

  let totalWeight = 0;
  for (const c of criteria) {
    totalWeight += c.weight;
  }

  async function loadEvent() {
    const { data, error } = await supabase
      .from("events")
      .select("name, scoring_closed_at, tie_break_criterion_id")
      .eq("id", id)
      .single();
    if (error) {
      Alert.alert("Could not load event", error.message);
      return;
    }
    setEventName(data.name);
    setScoring(scoringWindowOf(data.scoring_closed_at));
    setTieBreak(tieBreakOf(data.tie_break_criterion_id));
  }

  // The organizer declares which criterion settles a tie, before the event
  // (ADR 0006). Null is a declaration too — "no tie-break" — and it is the
  // state an event starts in, where tied contestants share a rank instead.
  // Only the owner may write this column; the database enforces that, so a
  // refused write surfaces here rather than being assumed impossible.
  async function declareTieBreak(criterionId: string | null) {
    setChangingTieBreak(true);
    const { data, error } = await supabase
      .from("events")
      .update({ tie_break_criterion_id: criterionId })
      .eq("id", id)
      .select("tie_break_criterion_id")
      .single();
    setChangingTieBreak(false);

    if (error) {
      Alert.alert("Could not change the tie-break criterion", error.message);
      return;
    }
    setTieBreak(tieBreakOf(data.tie_break_criterion_id));
  }

  // Closing ends the judging period for every judge of this event at once;
  // reopening lets them write again. Close is deliberately reversible: a judge
  // reporting a typo afterwards is the ordinary case (ADR 0003).
  async function changeScoring(close: boolean): Promise<boolean> {
    setChangingScoring(true);
    const { data, error } = await supabase
      .from("events")
      .update({ scoring_closed_at: close ? new Date().toISOString() : null })
      .eq("id", id)
      .select("scoring_closed_at")
      .single();
    setChangingScoring(false);

    if (error) {
      Alert.alert(
        close ? "Could not close scoring" : "Could not reopen scoring",
        error.message,
      );
      return false;
    }
    setScoring(scoringWindowOf(data.scoring_closed_at));
    return true;
  }

  // Closing is a verified act, not a button: the organizer sees what is and is
  // not scored first (ADR 0005). Reopening needs no prompt — it takes nothing
  // away. Nothing is written until the organizer confirms.
  async function askToClose() {
    setCloseCheck({ kind: "checking" });
    setCloseCheck(await checkCompleteness());
  }

  async function confirmClose() {
    if (await changeScoring(true)) {
      setCloseCheck(null);
    }
  }

  // Read fresh rather than from what the screen loaded on focus: a judge may
  // have joined or entered a score since, and the whole point of the prompt is
  // to show where scoring stands at the moment of the close.
  async function checkCompleteness(): Promise<CloseScoringCheck> {
    const [judgeRows, contestantRows, criterionRows] = await Promise.all([
      supabase.from("judges").select("id, name, user_id").eq("event_id", id),
      supabase.from("contestants").select("id, name").eq("event_id", id),
      supabase.from("criteria").select("id").eq("event_id", id),
    ]);

    const loadError =
      judgeRows.error?.message ??
      contestantRows.error?.message ??
      criterionRows.error?.message;
    if (loadError) {
      return { kind: "failed", reason: loadError };
    }

    const contestantIds = (contestantRows.data ?? []).map((c) => c.id);
    // `scores` has no event column, so the rows are read by contestant. Only
    // the triple is selected: completeness is which rows exist, never a score
    // value (ADR 0005).
    let scores: ScoreRowRef[] = [];
    if (contestantIds.length > 0) {
      const { data, error } = await supabase
        .from("scores")
        .select("judge_id, contestant_id, criterion_id")
        .in("contestant_id", contestantIds);
      if (error) {
        return { kind: "failed", reason: error.message };
      }
      scores = data ?? [];
    }

    return {
      kind: "ready",
      completeness: scoreCompleteness({
        judges: judgeRows.data ?? [],
        contestants: contestantRows.data ?? [],
        criteria: criterionRows.data ?? [],
        scores,
      }),
    };
  }

  async function loadContestants() {
    const { data, error } = await supabase
      .from("contestants")
      .select("id, name")
      .eq("event_id", id);
    if (error) {
      Alert.alert("Could not load contestants", error.message);
      return;
    }
    setContestants(data ?? []);
  }

  async function addContestant() {
    if (newContestant.trim() === "") return;
    const { error } = await supabase
      .from("contestants")
      .insert({ event_id: id, name: newContestant.trim() });
    if (error) {
      Alert.alert("Could not add contestant", error.message);
      return;
    }
    setNewContestant("");
    loadContestants();
  }

  async function loadCriteria() {
    const { data, error } = await supabase
      .from("criteria")
      .select("id, name, weight, max")
      .eq("event_id", id);
    if (error) {
      Alert.alert("Could not load criteria", error.message);
      return;
    }
    setCriteria(data ?? []);
  }

  async function addCriterion() {
    const weight = Number(newWeight);
    const max = Number(newMax);

    if (
      newCriterion.trim() === "" ||
      Number.isNaN(weight) ||
      Number.isNaN(max) ||
      weight <= 0 ||
      max <= 0
    ) {
      Alert.alert(
        "Check the criterion",
        "Give it a name, and a weight and max above 0.",
      );
      return;
    }

    if (totalWeight + weight > 100) {
      Alert.alert("Too much weight", `Only ${100 - totalWeight} left`);
      return;
    }

    const { error } = await supabase.from("criteria").insert({
      event_id: id,
      name: newCriterion.trim(),
      weight: newWeight.trim(),
      max: newMax.trim(),
    });
    if (error) {
      Alert.alert("Could not add criterion", error.message);
      return;
    }
    setNewCriterion("");
    setNewWeight("");
    setNewMax("");
    loadCriteria();
  }

  async function loadJudges() {
    const { data, error } = await supabase
      .from("judges")
      .select("id, name, join_code, user_id")
      .eq("event_id", id);
    if (error) {
      Alert.alert("Could not load judges", error.message);
      return;
    }
    setJudges(data ?? []);
  }

  async function addJudge() {
    if (newJudge.trim() === "") return;

    for (let attempt = 1; attempt <= 5; attempt++) {
      const { error } = await supabase.from("judges").insert({
        event_id: id,
        name: newJudge.trim(),
        join_code: generateRoomCode(),
      });

      if (!error) {
        setNewJudge("");
        loadJudges();
        return;
      }

      if (error.code !== "23505") {
        Alert.alert("Could not add judge", error.message);
        return;
      }
    }

    Alert.alert(
      "Could not add judge",
      "Couldn't find a free code. Please try again.",
    );
  }

  useFocusEffect(
    useCallback(() => {
      loadEvent();
      loadContestants();
      loadCriteria();
      loadJudges();
    }, [id]),
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: eventName }} />
      <ThemedText type="subtitle">Scoring</ThemedText>
      {scoring.kind === "unknown" ? (
        <ThemedText type="small">Checking whether scoring is open...</ThemedText>
      ) : (
        <>
          <ThemedText type="small">
            {scoring.kind === "open"
              ? "Scoring is open. Your judges can enter and change scores."
              : `Scoring closed on ${closedAtLabel(scoring.closedAt)}. Your judges can still see their scores but cannot change them.`}
          </ThemedText>
          <Button
            title={scoring.kind === "open" ? "Close scoring" : "Reopen scoring"}
            disabled={changingScoring || closeCheck !== null}
            onPress={() =>
              scoring.kind === "open" ? askToClose() : changeScoring(false)
            }
          />
        </>
      )}
      {closeCheck ? (
        <CloseScoringConfirmation
          check={closeCheck}
          closing={changingScoring}
          onCancel={() => setCloseCheck(null)}
          onConfirm={confirmClose}
        />
      ) : null}
      <ThemedText type="subtitle">Results</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Your contestants ranked by weighted total, from the scoresheets your
        judges have finished.
      </ThemedText>
      <Button
        title="See results"
        onPress={() =>
          router.push({ pathname: "/results/[id]", params: { id } })
        }
      />
      <ThemedText type="subtitle">Criteria</ThemedText>
      {criteria.map((c) => (
        <ThemedText key={c.id}>
          {c.name}: {c.weight}% (out of {c.max})
        </ThemedText>
      ))}
      <ThemedText type="small">
        Total weight: {totalWeight}%
        {totalWeight === 100 ? "✓" : "(must reach 100%)"}
      </ThemedText>
      <TextInput
        style={styles.input}
        placeholder="Criterion name (e.g. Talent)"
        value={newCriterion}
        onChangeText={setNewCriterion}
      />
      <TextInput
        style={styles.input}
        placeholder="Weight % (e.g. 40)"
        keyboardType="numeric"
        value={newWeight}
        onChangeText={setNewWeight}
      />
      <TextInput
        style={styles.input}
        placeholder="Max score (e.g. 10)"
        keyboardType="numeric"
        value={newMax}
        onChangeText={setNewMax}
      />
      <Button title="Add criterion" onPress={addCriterion} />
      <ThemedText type="subtitle">Tie-break</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        If two contestants finish on the same total, whoever averaged higher on
        this criterion places first. With no tie-break criterion they share a
        rank, shown as tied.
      </ThemedText>
      {criteria.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Add a criterion first. The tie-break is one of this event&apos;s own
          criteria.
        </ThemedText>
      ) : (
        <>
          <TieBreakOption
            label="No tie-break"
            selected={isNoTieBreakDeclared(tieBreak)}
            disabled={changingTieBreak}
            onPress={() => declareTieBreak(null)}
          />
          {criteria.map((c) => (
            <TieBreakOption
              key={c.id}
              label={c.name}
              selected={isDeclaredCriterion(tieBreak, c.id)}
              disabled={changingTieBreak}
              onPress={() => declareTieBreak(c.id)}
            />
          ))}
        </>
      )}
      <ThemedText type="subtitle">Contestants</ThemedText>
      {contestants.map((c, index) => (
        <ThemedText key={c.id}>
          {index + 1}. {c.name}
        </ThemedText>
      ))}
      <TextInput
        style={styles.input}
        placeholder="Contestant name"
        value={newContestant}
        onChangeText={setNewContestant}
      />
      <Button title="Add contestant" onPress={addContestant} />
      <ThemedText type="subtitle">Judges</ThemedText>
      {judges.map((j) => (
        <ThemedText key={j.id} selectable>
          {j.name}: {j.join_code} {j.user_id ? "✓ joined" : "(not joined yet)"}
        </ThemedText>
      ))}
      <TextInput
        style={styles.input}
        placeholder="Judge name"
        value={newJudge}
        onChangeText={setNewJudge}
      />
      <Button title="Add judge" onPress={addJudge} />
    </ScrollView>
  );
}

// One tie-break choice. Nothing is marked chosen until the event has loaded, so
// an unknown tie-break is not shown as the organizer having picked "none".
function TieBreakOption({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.tieBreakOption,
        {
          backgroundColor: selected
            ? theme.backgroundSelected
            : theme.backgroundElement,
          borderColor: selected ? theme.text : theme.backgroundSelected,
        },
      ]}
    >
      <ThemedText type={selected ? "smallBold" : "small"}>
        {selected ? `${label} ✓` : label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  input: {
    borderWidth: 1,
    borderColor: "#888",
    borderRadius: 8,
    padding: 12,
    color: "#888",
  },
  // Tall enough to tap one-handed without aiming.
  tieBreakOption: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    minHeight: 48,
    justifyContent: "center",
  },
});
