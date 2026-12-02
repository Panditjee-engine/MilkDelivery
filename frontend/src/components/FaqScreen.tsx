import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";

type Role = "customer" | "admin" | "delivery" | "worker" | "veterinary";
type Faq = { id: string; question: string; answer: string };

export function FaqLink({ role }: { role: Role }) {
  const router = useRouter();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      activeOpacity={0.8}
      style={s.link}
      onPress={() => router.push(`/(${role})/faqs` as any)}
    >
      <View style={s.linkIcon}>
        <Ionicons name="help-circle-outline" color="#FF956F" size={22} />
      </View>
      <Text style={s.question}>FAQs</Text>
      <Ionicons name="chevron-forward" color="#8B6D5C" size={20} />
    </TouchableOpacity>
  );
}

export default function FaqScreen({ role }: { role: Role }) {
  const router = useRouter();
  const [rows, setRows] = useState<Faq[]>([]),
    [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true),
    [refreshing, setRefreshing] = useState(false),
    [error, setError] = useState("");
  const [focused, setFocused] = useState(false);
  const refresh = React.useRef<() => void>(() => {});
  useFocusEffect(
    useCallback(() => {
      let active = true,
        pending = false;
      let controller: AbortController | null = null;
      const load = async (manual = false) => {
        if (pending) return;
        pending = true;
        if (manual) setRefreshing(true);
        controller = new AbortController();
        const timeout = setTimeout(() => controller?.abort(), 15000);
        try {
          const key =
            role === "worker"
              ? "worker_token"
              : role === "veterinary"
                ? "vet_token"
                : "access_token";
          const token = await AsyncStorage.getItem(key);
          if (!token) throw new Error("Please sign in to view FAQs.");
          const suffix =
            role === "worker" || role === "veterinary" ? `/${role}` : "";
          const response = await fetch(
            `${(process.env.EXPO_PUBLIC_BACKEND_URL || "").replace(/\/+$/, "")}/api/faqs${suffix}`,
            {
              headers: { Authorization: `Bearer ${token}` },
              signal: controller.signal,
            },
          );
          if (!response.ok)
            throw new Error(
              response.status === 401
                ? "Please sign in again."
                : "FAQs could not be loaded. Please try again.",
            );
          const data = await response.json();
          if (!Array.isArray(data)) throw new Error("Invalid FAQ response.");
          if (active) {
            setRows(data);
            setError("");
          }
        } catch (e: any) {
          if (active)
            setError(
              e.name === "AbortError"
                ? "Request timed out. Pull down to retry."
                : e.message,
            );
        } finally {
          clearTimeout(timeout);
          pending = false;
          if (active) {
            setLoading(false);
            setRefreshing(false);
          }
        }
      };
      refresh.current = () => {
        void load(true);
      };
      void load();
      const interval = setInterval(() => {
        if (AppState.currentState === "active") void load();
      }, 30000);
      const listener = AppState.addEventListener("change", (state) => {
        if (state === "active") void load();
      });
      return () => {
        active = false;
        controller?.abort();
        clearInterval(interval);
        listener.remove();
        refresh.current = () => {};
      };
    }, [role]),
  );
  const filtered = rows.filter((row) =>
    `${row.question} ${row.answer}`
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  );
  return (
    <SafeAreaView style={s.page} edges={["top"]}>
      <View style={s.header}>
        <TouchableOpacity
          accessibilityLabel="Go back"
          activeOpacity={0.7}
          style={s.backButton}
          onPress={() =>
            router.canGoBack()
              ? router.back()
              : router.replace(`/(${role})` as any)
          }
        >
          <Ionicons name="arrow-back" size={22} color="#FF956F" />
        </TouchableOpacity>
        <Text style={s.title}>FAQs</Text>
      </View>
      <View style={[s.searchRow, focused && s.searchFocused]}>
        <Ionicons name="search-outline" size={20} color="#8B6D5C" />
        <TextInput
          style={s.search}
          accessibilityLabel="Search FAQs"
          placeholder="Search questions"
          placeholderTextColor="#B09A8B"
          value={search}
          onChangeText={setSearch}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {!!search && (
          <TouchableOpacity
            accessibilityLabel="Clear search"
            onPress={() => setSearch("")}
          >
            <Ionicons name="close-circle" size={20} color="#8B6D5C" />
          </TouchableOpacity>
        )}
      </View>
      <View style={s.summary}>
        <Text style={s.section}>Frequently asked questions</Text>
        <View style={s.countPill}>
          <Text style={s.count}>{filtered.length}</Text>
        </View>
      </View>
      {error ? (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => refresh.current()}
          style={s.error}
        >
          <Ionicons name="alert-circle" size={20} color="#B42318" />
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              accessibilityRole="alert"
              style={{ color: "#B42318", lineHeight: 20 }}
            >
              {error}
            </Text>
            <Text style={s.retry}>Retry</Text>
          </View>
        </TouchableOpacity>
      ) : null}
      {loading ? (
        <ActivityIndicator style={{ marginTop: 30 }} color="#FF956F" />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(row) => row.id}
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => refresh.current()}
            />
          }
          ListEmptyComponent={
            <View style={s.emptyState}>
              <View style={s.emptyIcon}>
                <Ionicons
                  name="help-circle-outline"
                  size={36}
                  color="#BB6B3F"
                />
              </View>
              <Text style={s.empty}>
                {search ? "No matching questions." : "No FAQs published yet."}
              </Text>
            </View>
          }
          ListFooterComponent={
            <TouchableOpacity
              activeOpacity={0.8}
              style={s.support}
              onPress={() => router.push(`/(${role})/contact-support` as any)}
            >
              <View style={s.supportIcon}>
                <Ionicons name="headset-outline" size={22} color="#BB6B3F" />
              </View>
              <Text style={s.question}>Contact support</Text>
              <Ionicons name="arrow-forward" size={20} color="#BB6B3F" />
            </TouchableOpacity>
          }
          renderItem={({ item }) => (
            <View style={[s.card, expanded === item.id && s.activeCard]}>
              <TouchableOpacity
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ expanded: expanded === item.id }}
                style={s.row}
                onPress={() =>
                  setExpanded(expanded === item.id ? null : item.id)
                }
              >
                <Text style={s.question}>{item.question}</Text>
                <View
                  style={[s.toggle, expanded === item.id && s.toggleActive]}
                >
                  <Ionicons
                    name={expanded === item.id ? "remove" : "add"}
                    color={expanded === item.id ? "white" : "#BB6B3F"}
                    size={18}
                  />
                </View>
              </TouchableOpacity>
              {expanded === item.id && (
                <Text style={s.answer}>{item.answer}</Text>
              )}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}
const shadow = {
  shadowColor: "#7A4A2B",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.07,
  shadowRadius: 8,
  elevation: 2,
};
const s = StyleSheet.create({
  // Layout
  page: { flex: 1, backgroundColor: "#FFF8F2" },
  content: { padding: 16, paddingBottom: 40, gap: 12 },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#EBDACD",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#FF956F",
    letterSpacing: -0.3,
  },

  // Search
  searchRow: {
    marginHorizontal: 16,
    marginBottom: 18,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1.5,
    borderColor: "#EBDACD",
    backgroundColor: "white",
    borderRadius: 14,
    ...shadow,
  },
  searchFocused: { borderColor: "#FF956F" },
  search: { flex: 1, paddingVertical: 14, color: "#29251F", fontSize: 15 },

  // Summary
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 18,
    marginBottom: 4,
  },
  section: { flex: 1, fontSize: 15, fontWeight: "700", color: "#706256" },
  countPill: {
    minWidth: 28,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: "#FFE6D9",
    alignItems: "center",
  },
  count: { color: "#BB6B3F", fontWeight: "700", fontSize: 13 },

  // FAQ cards
  card: {
    backgroundColor: "white",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EBDACD",
    padding: 16,
    ...shadow,
  },
  activeCard: { borderColor: "#FF956F", borderLeftWidth: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 30 },
  question: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    color: "#29251F",
    lineHeight: 23,
  },
  answer: {
    fontSize: 15,
    lineHeight: 24,
    color: "#706256",
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#FFF0E8",
  },
  toggle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF0E8",
  },
  toggleActive: { backgroundColor: "#FF956F" },

  // Support footer
  support: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    marginTop: 10,
    backgroundColor: "#FFF0E8",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F7D5C2",
  },
  supportIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "white",
  },

  // Empty + error
  emptyState: { alignItems: "center", paddingTop: 28, gap: 4 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF0E8",
  },
  empty: {
    textAlign: "center",
    color: "#706256",
    paddingVertical: 16,
    fontSize: 15,
  },
  error: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 12,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
  },
  retry: { color: "#B42318", fontWeight: "700" },

  // FaqLink
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    margin: 16,
    backgroundColor: "white",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EBDACD",
    ...shadow,
  },
  linkIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF0E8",
  },
});
