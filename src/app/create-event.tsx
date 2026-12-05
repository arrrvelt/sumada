import { ThemedText } from "@/components/themed-text";
import { generateRoomCode } from "@/lib/room-code";
import { supabase } from "@/lib/supabase";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Button, StyleSheet, TextInput, View } from "react-native";

export default function CreateEventScreen() {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  async function createEvent() {
    if (name.trim() === "") {
      Alert.alert("Give your event a name");
      return;
    }

    setSaving(true);
    // Room codes are random and events.room_code is unique, so two events can
    // land on the same code. Retry with a fresh one, like addJudge does for
    // judge join codes. The finally clause frees the button on every exit.
    try {
      for (let attempt = 1; attempt <= 5; attempt++) {
        const { error } = await supabase
          .from("events")
          .insert({ name: name.trim(), room_code: generateRoomCode() });

        if (!error) {
          router.back();
          return;
        }

        // 23505 is Postgres' unique-violation code: the code was taken.
        if (error.code !== "23505") {
          Alert.alert("Could not create event", error.message);
          return;
        }
      }

      Alert.alert(
        "Could not create event",
        "Couldn't find a free code. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <ThemedText>Event name</ThemedText>
      <TextInput
        style={styles.input}
        placeholder="e.g. Mr. & Ms. Intramurals 2026"
        value={name}
        onChangeText={setName}
      />
      <Button
        title={saving ? "Creating..." : "Create event"}
        onPress={createEvent}
        disabled={saving}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12 },
  input: {
    borderWidth: 1,
    borderColor: "#888",
    borderRadius: 8,
    padding: 12,
    color: "#888",
  },
});
