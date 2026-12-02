import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "../constants/colors";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { Image } from "react-native";
import SupportScreenshots from "./SupportScreenshots";
import {
  supportRequest,
  supportRequestId,
  SupportRole,
  SupportFarm,
  Ticket,
  ticketStatuses,
} from "../services/support";

export function SupportLink({ role }: { role: SupportRole }) {
  const router = useRouter();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      activeOpacity={0.8}
      style={s.link}
      onPress={() => router.push(`/(${role})/contact-support` as any)}
    >
      <View style={s.linkIcon}>
        <Ionicons name="headset-outline" size={22} color={Colors.primary} />
      </View>
      <Text style={[s.subject, { flex: 1 }]}>Help & Support</Text>
      <Ionicons name="chevron-forward" size={20} color={Colors.secondary} />
    </TouchableOpacity>
  );
}
function Header({ title, back }: { title: string; back: () => void }) {
  return (
    <View style={s.header}>
      <TouchableOpacity
        accessibilityLabel="Go back"
        activeOpacity={0.7}
        style={s.backButton}
        onPress={back}
      >
        <Ionicons name="arrow-back" size={22} color={Colors.primary} />
      </TouchableOpacity>
      <Text style={s.title} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}
function Badge({ status }: { status: string }) {
  const colors: Record<string, [string, string]> = {
    open: ["#2463A6", "#EBF4FF"],
    in_progress: ["#7A48A6", "#F4ECFC"],
    waiting_on_user: ["#98620E", "#FFF4D9"],
    resolved: ["#16804A", "#EAF7EF"],
    closed: ["#626B75", "#F0F2F4"],
  };
  const [color, backgroundColor] = colors[status] || colors.open;
  return (
    <View style={[s.badgeWrap, { backgroundColor }]}>
      <View style={[s.badgeDot, { backgroundColor: color }]} />
      <Text style={[s.badge, { color }]}>
        {ticketStatuses[status] || status}
      </Text>
    </View>
  );
}
const date = (value: string) => new Date(value).toLocaleString();

export default function SupportScreen({ role }: { role: SupportRole }) {
  const router = useRouter();
  const [farms, setFarms] = useState<SupportFarm[]>([]),
    [farmId, setFarmId] = useState("");
  const [rows, setRows] = useState<Ticket[]>([]),
    [total, setTotal] = useState(0),
    [offset, setOffset] = useState(0),
    [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true),
    [refreshing, setRefreshing] = useState(false),
    [error, setError] = useState("");
  const [newTicket, setNewTicket] = useState(false),
    [subject, setSubject] = useState(""),
    [message, setMessage] = useState(""),
    [reference, setReference] = useState(""),
    [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false),
    [formError, setFormError] = useState("");
  const [screenshots, setScreenshots] = useState<
      { uri: string; data: string }[]
    >([]),
    [picking, setPicking] = useState(false);
  const pickScreenshot = async () => {
    if (picking || busy || screenshots.length >= 3) return;
    setPicking(true);
    setFormError("");
    try {
      // The system picker grants access only to the selected image.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 1,
        allowsMultipleSelection: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const scale = Math.min(1, 1800 / Math.max(asset.width, asset.height));
      const image = await ImageManipulator.manipulateAsync(
        asset.uri,
        [
          {
            resize: {
              width: Math.max(1, Math.round(asset.width * scale)),
              height: Math.max(1, Math.round(asset.height * scale)),
            },
          },
        ],
        {
          compress: 0.85,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        },
      );
      if (!image.base64 || image.base64.length > 2000000) {
        setFormError(
          "This screenshot is too large. Choose a smaller image (under 1.5 MB).",
        );
        return;
      }
      setScreenshots((current) =>
        [
          ...current,
          { uri: image.uri, data: `data:image/jpeg;base64,${image.base64}` },
        ].slice(0, 3),
      );
      operation.current = null;
    } catch {
      setFormError(
        "Could not prepare the screenshot. Please try another image.",
      );
    } finally {
      setPicking(false);
    }
  };
  const operation = useRef<string | null>(null),
    refresh = useRef<() => void>(() => {});
  const farm = farms.find((value) => value.id === farmId) || farms[0];
  useFocusEffect(
    useCallback(() => {
      let active = true,
        pending = false;
      const load = async (manual = false) => {
        if (pending) return;
        pending = true;
        if (manual) setRefreshing(true);
        try {
          const [context, list] = await Promise.all([
            supportRequest<{ farms: SupportFarm[] }>(role, "/context"),
            supportRequest<{ items: Ticket[]; total: number }>(
              role,
              `/tickets?offset=${offset}&limit=30${status ? `&status=${status}` : ""}`,
            ),
          ]);
          if (active) {
            setFarms(context.farms);
            setRows(list.items);
            setTotal(list.total);
            setError("");
          }
        } catch (e: any) {
          if (active) setError(e.message);
        } finally {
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
      const timer = setInterval(() => {
        if (AppState.currentState === "active") void load();
      }, 30000);
      const listener = AppState.addEventListener("change", (state) => {
        if (state === "active") void load();
      });
      return () => {
        active = false;
        clearInterval(timer);
        listener.remove();
        refresh.current = () => {};
      };
    }, [role, offset, status]),
  );
  const openContact = async (kind: "phone" | "email") => {
    const value = farm?.settings[kind];
    if (!value) return;
    try {
      await Linking.openURL(
        kind === "phone"
          ? `tel:${value}`
          : `mailto:${encodeURIComponent(value)}`,
      );
    } catch {
      Alert.alert(
        "Unable to open",
        `Please ${kind === "phone" ? "call" : "email"} ${value}, or create a support ticket below.`,
      );
    }
  };
  const resetOperation = () => {
    operation.current = null;
  };
  const submit = async () => {
    if (busy || picking || !farm) return;
    setBusy(true);
    setFormError("");
    if (!operation.current) operation.current = supportRequestId();
    try {
      const ticket = await supportRequest<Ticket>(role, "/tickets", {
        method: "POST",
        body: JSON.stringify({
          request_id: operation.current,
          farm_id: farm.id,
          subject: subject.trim(),
          message: message.trim(),
          category,
          reference: reference.trim(),
          screenshots: screenshots.map((image) => image.data),
        }),
      });
      setNewTicket(false);
      setSubject("");
      setMessage("");
      setReference("");
      setScreenshots([]);
      operation.current = null;
      router.push({
        pathname: `/(${role})/support-ticket` as any,
        params: { id: ticket.id },
      });
    } catch (e: any) {
      setFormError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView edges={["top"]} style={s.page}>
      <Header
        title="Help & Support"
        back={() =>
          router.canGoBack()
            ? router.back()
            : router.replace(`/(${role})` as any)
        }
      />
      <FlatList
        data={rows}
        keyExtractor={(item) => item.id}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => refresh.current()}
          />
        }
        ListHeaderComponent={
          <View style={s.stack}>
            {error ? (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => refresh.current()}
              >
                <View style={s.errorBox}>
                  <Ionicons name="alert-circle" size={20} color="#B42318" />
                  <Text
                    accessibilityRole="alert"
                    style={[s.error, { flex: 1 }]}
                  >
                    {error} Tap to retry.
                  </Text>
                </View>
              </TouchableOpacity>
            ) : null}
            {farms.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {farms.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.8}
                    style={[s.chip, item.id === farm?.id && s.chipSelected]}
                    onPress={() => {
                      setFarmId(item.id);
                      setCategory("");
                      resetOperation();
                    }}
                  >
                    <Text
                      style={[
                        s.chipText,
                        item.id === farm?.id && s.chipTextSelected,
                      ]}
                    >
                      {item.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
            {farm && (
              <View style={s.farmCard}>
                <Text style={s.section}>{farm.name}</Text>
                <View style={s.wrap}>
                  {farm.settings.phone ? (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={s.contact}
                      onPress={() => void openContact("phone")}
                    >
                      <Ionicons
                        name="call-outline"
                        size={18}
                        color={Colors.primaryDark}
                      />
                      <Text style={s.contactText}>{farm.settings.phone}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {farm.settings.email ? (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={s.contact}
                      onPress={() => void openContact("email")}
                    >
                      <Ionicons name="mail-outline" size={18} color="#2463A6" />
                      <Text style={[s.contactText, { flexShrink: 1 }]}>
                        {farm.settings.email}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                {farm.settings.hours ? (
                  <View style={s.hoursRow}>
                    <Ionicons
                      name="time-outline"
                      size={15}
                      color={Colors.textSecondary}
                    />
                    <Text style={s.muted}>
                      {farm.settings.hours} · {farm.settings.timezone}
                    </Text>
                  </View>
                ) : null}
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={s.primary}
                  onPress={() => {
                    setFormError("");
                    setCategory((current) =>
                      farm.settings.categories.includes(current)
                        ? current
                        : farm.settings.categories[0] || "",
                    );
                    setNewTicket(true);
                  }}
                >
                  <Ionicons name="add-circle-outline" size={22} color="white" />
                  <Text style={s.primaryText}>New ticket</Text>
                </TouchableOpacity>
              </View>
            )}
            <View style={s.between}>
              <Text style={s.section}>My tickets</Text>
              <View style={s.countPill}>
                <Text style={s.countText}>{total}</Text>
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {[["", "All"], ...Object.entries(ticketStatuses)].map(
                ([value, label]) => (
                  <TouchableOpacity
                    key={value}
                    activeOpacity={0.8}
                    onPress={() => {
                      setStatus(value);
                      setOffset(0);
                    }}
                    style={[s.chip, status === value && s.chipSelected]}
                  >
                    <Text
                      style={[
                        s.chipText,
                        status === value && s.chipTextSelected,
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                ),
              )}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator
              style={{ marginVertical: 32 }}
              color={Colors.primary}
            />
          ) : (
            <View style={s.emptyWrap}>
              <View style={s.emptyIcon}>
                <Ionicons
                  name="chatbubbles-outline"
                  size={34}
                  color={Colors.primaryDark}
                />
              </View>
              <Text style={s.empty}>
                {error ? "Tickets could not be loaded." : "No tickets found."}
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={0.85}
            accessibilityRole="button"
            style={s.card}
            onPress={() =>
              router.push({
                pathname: `/(${role})/support-ticket` as any,
                params: { id: item.id },
              })
            }
          >
            <View style={s.between}>
              <Text style={s.ticketNumber}>{item.number}</Text>
              <Badge status={item.status} />
            </View>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              <Text style={[s.subject, { flex: 1 }]} numberOfLines={2}>
                {item.subject}
              </Text>
              <Ionicons
                name="chevron-forward"
                color={Colors.secondary}
                size={18}
              />
            </View>
            <Text style={s.muted}>
              {item.farm_name} · {item.category}
              {item.screenshots?.length
                ? ` · ${item.screenshots.length} attachments`
                : ""}
            </Text>
            <View
              style={[
                s.between,
                {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: Colors.divider,
                  paddingTop: 10,
                  marginTop: 2,
                },
              ]}
            >
              <Text style={s.muted}>{date(item.updated_at)}</Text>
              {item.last_admin_at &&
              (!item.user_seen_at ||
                new Date(item.last_admin_at) > new Date(item.user_seen_at)) ? (
                <View style={s.newReply}>
                  <View style={s.newReplyDot} />
                  <Text style={s.newReplyText}>New reply</Text>
                </View>
              ) : null}
            </View>
          </TouchableOpacity>
        )}
        ListFooterComponent={
          <View style={[s.between, s.pager]}>
            <TouchableOpacity
              activeOpacity={0.7}
              disabled={!offset}
              onPress={() => setOffset(Math.max(0, offset - 30))}
            >
              <Text style={[s.pagerText, !offset && s.disabled]}>Previous</Text>
            </TouchableOpacity>
            <Text style={s.muted}>
              {total ? offset + 1 : 0}–{Math.min(offset + 30, total)} of {total}
            </Text>
            <TouchableOpacity
              activeOpacity={0.7}
              disabled={offset + 30 >= total}
              onPress={() => setOffset(offset + 30)}
            >
              <Text style={[s.pagerText, offset + 30 >= total && s.disabled]}>
                Next
              </Text>
            </TouchableOpacity>
          </View>
        }
      />
      <Modal
        visible={newTicket}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          if (!busy) setNewTicket(false);
        }}
      >
        <SafeAreaView style={s.page}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <Header
              title="New ticket"
              back={() => {
                if (!busy) setNewTicket(false);
              }}
            />
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={s.content}
            >
              <Text style={s.section}>{farm?.name}</Text>
              {formError ? (
                <View style={s.errorBox}>
                  <Ionicons name="alert-circle" size={20} color="#B42318" />
                  <Text
                    accessibilityRole="alert"
                    style={[s.error, { flex: 1 }]}
                  >
                    {formError}
                  </Text>
                </View>
              ) : null}
              <Text style={s.label}>Category</Text>
              <View style={s.wrap}>
                {farm?.settings.categories.map((value) => (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    disabled={busy}
                    key={value}
                    style={[
                      s.chip,
                      { marginRight: 0 },
                      category === value && s.chipSelected,
                    ]}
                    onPress={() => {
                      setCategory(value);
                      resetOperation();
                    }}
                  >
                    <Text
                      style={[
                        s.chipText,
                        category === value && s.chipTextSelected,
                      ]}
                    >
                      {value}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={s.label}>Subject</Text>
              <TextInput
                accessibilityLabel="Subject"
                editable={!busy}
                style={s.input}
                placeholderTextColor={Colors.textSecondary}
                value={subject}
                maxLength={160}
                onChangeText={(value) => {
                  setSubject(value);
                  resetOperation();
                }}
              />
              <Text style={s.label}>
                Order or subscription reference (optional)
              </Text>
              <TextInput
                accessibilityLabel="Reference"
                editable={!busy}
                style={s.input}
                placeholderTextColor={Colors.textSecondary}
                value={reference}
                maxLength={100}
                onChangeText={(value) => {
                  setReference(value);
                  resetOperation();
                }}
              />
              <View style={s.between}>
                <Text style={s.label}>
                  Screenshots · {screenshots.length}/3
                </Text>
                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  disabled={busy || picking || screenshots.length >= 3}
                  onPress={() => void pickScreenshot()}
                  style={[
                    s.attachmentButton,
                    (busy || picking || screenshots.length >= 3) && s.disabled,
                  ]}
                >
                  <Ionicons
                    name="image-outline"
                    size={18}
                    color={Colors.primaryDark}
                  />
                  <Text style={s.chipText}>
                    {picking ? "Preparing..." : "Add screenshot"}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={s.wrap}>
                {screenshots.map((image, index) => (
                  <View key={image.uri} style={s.thumbnail}>
                    <Image
                      source={{ uri: image.uri }}
                      style={{
                        width: "100%",
                        height: "100%",
                        borderRadius: 12,
                      }}
                      resizeMode="cover"
                    />
                    <TouchableOpacity
                      accessibilityLabel={`Remove screenshot ${index + 1}`}
                      disabled={busy}
                      onPress={() => {
                        setScreenshots((current) =>
                          current.filter((_, i) => i !== index),
                        );
                        resetOperation();
                      }}
                      style={s.removeImage}
                    >
                      <Ionicons name="close" size={16} color="white" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
              <Text style={s.label}>Your query</Text>
              <TextInput
                accessibilityLabel="Your query"
                editable={!busy}
                style={[s.input, s.multiline]}
                multiline
                textAlignVertical="top"
                placeholderTextColor={Colors.textSecondary}
                value={message}
                maxLength={4000}
                onChangeText={(value) => {
                  setMessage(value);
                  resetOperation();
                }}
              />
            </ScrollView>
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={
                busy ||
                picking ||
                subject.trim().length < 3 ||
                message.trim().length < 5 ||
                !category
              }
              style={[
                s.primary,
                s.footer,
                (busy ||
                  picking ||
                  subject.trim().length < 3 ||
                  message.trim().length < 5 ||
                  !category) &&
                  s.disabled,
              ]}
              onPress={() => void submit()}
            >
              {busy ? <ActivityIndicator color="white" /> : null}
              <Text style={s.primaryText}>
                {busy ? "Submitting..." : "Submit ticket"}
              </Text>
            </TouchableOpacity>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

export function SupportTicketScreen({ role }: { role: SupportRole }) {
  const params = useLocalSearchParams<{ id: string }>(),
    id = Array.isArray(params.id) ? params.id[0] : params.id,
    router = useRouter();
  const [ticket, setTicket] = useState<Ticket | null>(null),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const refresh = useRef<() => void>(() => {}),
    operation = useRef<{ type: string; body: any } | null>(null),
    busyRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      let active = true,
        pending = false;
      const load = async () => {
        if (pending || busyRef.current || !id) return;
        pending = true;
        try {
          const data = await supportRequest<Ticket>(
            role,
            `/tickets/${encodeURIComponent(id)}`,
          );
          if (active) {
            setTicket(data);
            setError("");
            await supportRequest(
              role,
              `/tickets/${encodeURIComponent(id)}/read`,
              { method: "POST" },
            );
          }
        } catch (e: any) {
          if (active) setError(e.message);
        } finally {
          pending = false;
        }
      };
      refresh.current = () => {
        void load();
      };
      void load();
      const timer = setInterval(() => {
        if (AppState.currentState === "active") void load();
      }, 30000);
      return () => {
        active = false;
        clearInterval(timer);
        refresh.current = () => {};
      };
    }, [role, id]),
  );
  const action = async (type: string) => {
    if (!ticket || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    if (!operation.current || operation.current.type !== type)
      operation.current = {
        type,
        body: {
          request_id: supportRequestId(),
          revision: ticket.revision,
          ...(type === "reply"
            ? { message: message.trim() }
            : {
                status: type,
                priority: ticket.priority,
                reason:
                  type === "closed"
                    ? "Closed by requester"
                    : "Reopened by requester",
              }),
        },
      };
    try {
      const data = await supportRequest<Ticket>(
        role,
        `/tickets/${encodeURIComponent(id)}${type === "reply" ? "/messages" : ""}`,
        {
          method: type === "reply" ? "POST" : "PATCH",
          body: JSON.stringify(operation.current.body),
        },
      );
      setTicket(data);
      if (type === "reply") setMessage("");
      operation.current = null;
    } catch (e: any) {
      setError(e.message);
      if (e.status === 409) {
        operation.current = null;
        try {
          setTicket(
            await supportRequest<Ticket>(
              role,
              `/tickets/${encodeURIComponent(id)}`,
            ),
          );
        } catch {
          /* Preserve the action error. */
        }
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return (
    <SafeAreaView edges={["top"]} style={s.page}>
      <Header
        title={ticket?.number || "Support ticket"}
        back={() =>
          router.canGoBack()
            ? router.back()
            : router.replace(`/(${role})/contact-support` as any)
        }
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={false}
              onRefresh={() => refresh.current()}
            />
          }
        >
          {error ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => refresh.current()}
            >
              <View style={s.errorBox}>
                <Ionicons name="alert-circle" size={20} color="#B42318" />
                <Text accessibilityRole="alert" style={[s.error, { flex: 1 }]}>
                  {error} Tap to refresh.
                </Text>
              </View>
            </TouchableOpacity>
          ) : null}
          {!ticket ? (
            !error ? (
              <ActivityIndicator
                style={{ marginVertical: 32 }}
                color={Colors.primary}
              />
            ) : null
          ) : (
            <>
              <View style={s.farmCard}>
                <Text style={s.section}>{ticket.subject}</Text>
                <View style={s.between}>
                  <Text style={s.muted}>
                    {ticket.category} · {ticket.farm_name}
                  </Text>
                  <Badge status={ticket.status} />
                </View>
                {ticket.reference ? (
                  <View style={s.hoursRow}>
                    <Ionicons
                      name="pricetag-outline"
                      size={15}
                      color={Colors.textSecondary}
                    />
                    <Text style={s.muted}>Reference: {ticket.reference}</Text>
                  </View>
                ) : null}
              </View>
              <SupportScreenshots
                role={role}
                ticketId={ticket.id}
                images={ticket.screenshots}
              />
              <Text style={s.section}>Conversation</Text>
              {ticket.messages.map((item) => (
                <View
                  key={item.id}
                  style={[
                    s.card,
                    s.message,
                    item.side === "admin" ? s.messageAdmin : s.messageUser,
                  ]}
                >
                  <Text style={s.muted}>
                    {item.author} · {date(item.at)}
                  </Text>
                  <Text
                    style={[
                      s.body,
                      item.kind === "status" && { fontStyle: "italic" },
                    ]}
                  >
                    {item.text}
                  </Text>
                </View>
              ))}
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={busy}
                style={s.secondary}
                onPress={() => {
                  const next = ["closed", "resolved"].includes(ticket.status)
                    ? "open"
                    : "closed";
                  Alert.alert(
                    next === "open" ? "Reopen ticket?" : "Close ticket?",
                    "Your conversation history will be kept.",
                    [
                      { text: "Cancel", style: "cancel" },
                      { text: "Confirm", onPress: () => void action(next) },
                    ],
                  );
                }}
              >
                <Ionicons
                  name={
                    ["closed", "resolved"].includes(ticket.status)
                      ? "refresh-outline"
                      : "checkmark-circle-outline"
                  }
                  size={19}
                  color={Colors.primaryDark}
                />
                <Text style={s.chipText}>
                  {["closed", "resolved"].includes(ticket.status)
                    ? "Reopen ticket"
                    : "Close ticket"}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
        {ticket && !["closed", "resolved"].includes(ticket.status) && (
          <View style={s.composer}>
            <TextInput
              style={[s.input, s.composerInput]}
              accessibilityLabel="Reply"
              placeholder="Write a reply"
              placeholderTextColor={Colors.textSecondary}
              multiline
              value={message}
              maxLength={4000}
              editable={!busy}
              onChangeText={(value) => {
                setMessage(value);
                operation.current = null;
              }}
            />
            <TouchableOpacity
              activeOpacity={0.85}
              accessibilityLabel="Send reply"
              disabled={busy || !message.trim()}
              style={[s.send, (busy || !message.trim()) && s.disabled]}
              onPress={() => void action("reply")}
            >
              <Ionicons name="send" size={20} color="white" />
            </TouchableOpacity>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const shadow = {
  shadowColor: "#0F172A",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.06,
  shadowRadius: 8,
  elevation: 2,
};
const s = StyleSheet.create({
  // Layout
  page: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  stack: { gap: 16, marginBottom: 6 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  between: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "white",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceSecondary,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: Colors.primaryDark,
    flex: 1,
    letterSpacing: -0.2,
  },

  // Typography
  section: {
    fontSize: 18,
    fontWeight: "700",
    color: Colors.text,
    letterSpacing: -0.2,
  },
  subject: {
    fontSize: 16,
    fontWeight: "600",
    color: Colors.text,
    flexShrink: 1,
    lineHeight: 22,
  },
  body: { fontSize: 15, lineHeight: 22, color: Colors.text },
  muted: {
    fontSize: 12,
    lineHeight: 18,
    color: Colors.textSecondary,
    flexShrink: 1,
  },
  label: { fontSize: 14, fontWeight: "600", color: Colors.text, marginTop: 4 },
  ticketNumber: {
    fontSize: 12,
    fontWeight: "700",
    color: Colors.textSecondary,
    letterSpacing: 0.3,
  },

  // Cards
  card: {
    backgroundColor: "white",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    padding: 16,
    gap: 10,
    marginBottom: 12,
    ...shadow,
  },
  farmCard: {
    backgroundColor: "white",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    padding: 16,
    gap: 12,
    ...shadow,
  },
  message: { marginBottom: 0 },
  messageUser: { borderLeftWidth: 3, borderLeftColor: Colors.primary },
  messageAdmin: {
    borderColor: "#B8D6F0",
    backgroundColor: "#F2F8FF",
    borderLeftWidth: 3,
    borderLeftColor: "#2463A6",
  },

  // Chips
  chip: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: "white",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
  },
  chipSelected: {
    backgroundColor: Colors.surfaceSecondary,
    borderColor: Colors.primary,
  },
  chipText: { fontSize: 14, fontWeight: "600", color: Colors.text },
  chipTextSelected: { color: Colors.primaryDark },

  // Buttons
  primary: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  primaryText: { color: "white", fontWeight: "700", fontSize: 16 },
  secondary: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: "white",
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 6,
  },
  attachmentButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: Colors.surfaceSecondary,
  },
  footer: { marginHorizontal: 16, marginTop: 8, marginBottom: 16 },
  disabled: { opacity: 0.4 },

  // Inputs
  input: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.text,
  },
  multiline: { minHeight: 140 },
  composer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 20,
    backgroundColor: "white",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    alignItems: "flex-end",
  },
  composerInput: { flex: 1, maxHeight: 120, borderRadius: 22, paddingTop: 12 },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  // Status + badges
  badgeWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badge: { fontSize: 12, fontWeight: "700" },
  countPill: {
    minWidth: 28,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: "center",
  },
  countText: { fontSize: 13, fontWeight: "700", color: Colors.primaryDark },
  newReply: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EBF4FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  newReplyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#2463A6",
  },
  newReplyText: { color: "#2463A6", fontSize: 12, fontWeight: "700" },

  // Contact
  contact: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: Colors.background,
    flexShrink: 1,
  },
  contactText: { fontSize: 14, fontWeight: "500", color: Colors.text },
  hoursRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  link: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    backgroundColor: "white",
    margin: 16,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    borderRadius: 16,
    ...shadow,
  },
  linkIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceSecondary,
  },

  // Feedback / empty
  error: { color: "#B42318", lineHeight: 21, fontSize: 14 },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
  },
  empty: {
    paddingVertical: 4,
    textAlign: "center",
    color: Colors.textSecondary,
    fontSize: 15,
  },
  emptyWrap: { alignItems: "center", paddingVertical: 32, gap: 10 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceSecondary,
  },

  // Pager
  pager: { paddingVertical: 12, paddingHorizontal: 4 },
  pagerText: { fontSize: 15, fontWeight: "600", color: Colors.primaryDark },

  // Screenshots
  thumbnail: { width: 92, height: 108, position: "relative" },
  removeImage: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(30,30,30,0.8)",
  },
});
