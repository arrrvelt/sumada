import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  Alert,
  Button,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { supabase } from "@/lib/supabase";

type JudgeInfo = {
  id: string;
  name: string;
  event_id: string;
  events: { name: string } | null;
};
type ContestantRow = { id: string; name: string };

export default function JudgeScreen() {
  const [judge, setJudge] = useState<JudgeInfo | null>(null);
  const [contestants, setContestants] = useState<ContestantRow[]>([]);
  const [code, setCode] = useState("");
  const theme = useTheme();

  async function loadContestants(eventId: string) {
    const { data, error } = await supabase
      .from("contestants")
      .select("id, name")
      .eq("event_id", eventId)
      .order("name");
    if (error) {
      Alert.alert("Could not load the contestants", error.message);
      return;
    }
    setContestants(data ?? []);
  }

  async function loadJudge() {
    const { data, error } = await supabase
      .from("judges")
      .select("id, name, event_id, events(name)")
      .maybeSingle();
    if (error) {
      Alert.alert("Could not load your judge info", error.message);
      return;
    }
    const info = data as JudgeInfo | null;
    setJudge(info);
    if (info) {
      loadContestants(info.event_id);
    } else {
      setContestants([]);
    }
  }

  async function claimCode() {
    const { error } = await supabase.rpc("claim_judge", {
      code: code.trim().toUpperCase(),
    });
    if (error) {
      Alert.alert("Could not join", error.message);
      return;
    }
    setCode("");
    loadJudge();
  }

  useFocusEffect(
    useCallback(() => {
      loadJudge();
    }, []),
  );

  return (
    <SafeAreaView
      style={[styles.container, judge ? undefined : styles.centered]}
    >
      {judge ? (
        <>
          <ThemedText type="title">Hi, {judge.name}!</ThemedText>
          <ThemedText>You&apos;re judging {judge.events?.name}.</ThemedText>
          <ThemedText type="smallBold" themeColor="textSecondary">
            Contestants
          </ThemedText>
          <FlatList
            style={styles.list}
            contentContainerStyle={styles.listContent}
            data={contestants}
            keyExtractor={(contestant) => contestant.id}
            renderItem={({ item }) => (
              <Pressable
                style={({ pressed }) => [
                  styles.contestant,
                  {
                    backgroundColor: pressed
                      ? theme.backgroundSelected
                      : theme.backgroundElement,
                  },
                ]}
                onPress={() =>
                  router.push({
                    pathname: "/judge/[contestantId]",
                    params: { contestantId: item.id },
                  })
                }
              >
                <ThemedText>{item.name}</ThemedText>
              </Pressable>
            )}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary">
                No contestants yet.
              </ThemedText>
            }
          />
        </>
      ) : (
        <>
          <ThemedText type="title">Enter your judge code</ThemedText>
          <TextInput
            style={styles.input}
            placeholder="e.g. K7PX2M"
            autoCapitalize="characters"
            value={code}
            onChangeText={setCode}
          />
          <Button title="Join" onPress={claimCode} />
        </>
      )}
      <Button title="Leave" onPress={() => supabase.auth.signOut()} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12 },
  centered: { justifyContent: "center" },
  list: { flex: 1 },
  listContent: { gap: Spacing.two },
  contestant: { borderRadius: 8, padding: Spacing.three },
  input: {
    borderWidth: 1,
    borderColor: "#888",
    borderRadius: 8,
    padding: 12,
    color: "#888",
    fontSize: 20,
    letterSpacing: 4,
  },
});
