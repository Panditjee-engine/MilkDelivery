import ServiceSlotPicker, {
  isServiceProduct,
  productStock,
} from "../../src/components/ServiceSlotPicker";
import NewProductBadge from "../../src/components/NewProductBadge";
import { useLoyaltyQuote } from "../../src/hooks/useLoyaltyQuote";
import LoyaltyBreakdown from "../../src/components/LoyaltyBreakdown";
import { selectCoupon } from "../../src/services/couponSelection";
import { newlyAddedProducts } from "../../src/utils/newProducts";
import WishlistToast from "../../src/components/WishlistToast";
import { useProductAgeClock } from "../../src/hooks/useProductAgeClock";
import { StatusBar } from "expo-status-bar";
import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TouchableOpacity,
  Easing,
  TouchableWithoutFeedback,
  RefreshControl,
  Modal,
  Animated,
  Vibration,
  Image,
  Dimensions,
  Alert,
  NativeModules,
  AppState,
  Platform,
} from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useProductVisibilitySync } from "../../src/hooks/useProductVisibilitySync";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import {
  SafeAreaView,
  useSafeAreaInsets,
  SafeAreaProvider,
} from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { api } from "../../src/services/api";
import { Colors } from "../../src/constants/colors";
import Button from "../../src/components/Button";
import LoadingScreen from "../../src/components/LoadingScreen";
import { useAuth } from "../../src/contexts/AuthContext";
import { requireCustomerName } from "../../src/utils/customerName";
import {
  useCatalogOrder,
  orderedSections,
  buyableProduct,
} from "../../src/hooks/useCatalogOrder";
import {
  formatDeliveryAddress,
  hasCompleteDeliveryAddress,
} from "../../src/utils/address";
import {
  getOrderCutoffBadgeText,
  getOrderCutoffBlockedMessage,
  getOrderCutoffForProduct,
  isOrderCutoffPassed,
  type OrderCutoffRule,
} from "../../src/utils/orderCutoff";
import {
  getDeliveryWindowBadgeText,
  getDeliveryWindowForProduct,
  type DeliveryWindowRule,
} from "../../src/utils/deliveryWindow";

const SCREEN_WIDTH = Dimensions.get("window").width;
const GRID_PADDING = 20;
const GRID_GAP = 12;
const CARD_WIDTH = Math.floor((SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP) / 2);
const NEW_BANNER_WIDTH = SCREEN_WIDTH;
const BANNER_H = 240; // banner height below the status bar; adjust to taste
const DAIRY_CATEGORIES = ["milk", "dairy"];
const resolveProductId = (product: any) =>
  product?.id || product?._id || product?.product_id || null;
const NEWLY_ADDED_SLIDES = [
  {
    id: "new-1",
    title: "Fresh dairy, every day",
    subtitle: "Newly added products from trusted farms",
    kicker: "Gau Satva",
    colors: ["#123524", "#1f6f43"],
    image: require("../../assets/images/bull-cow.png"),
  },
  {
    id: "new-2",
    title: "Pure milk picks",
    subtitle: "Morning fresh collection for your home",
    kicker: "New Arrival",
    colors: ["#0f3c66", "#2563EB"],
    image: require("../../assets/images/1cow.png"),
  },
  {
    id: "new-3",
    title: "Farm fresh range",
    subtitle: "Healthy daily essentials just added",
    kicker: "Fresh Stock",
    colors: ["#14532d", "#16A34A"],
    image: require("../../assets/images/calf-cow.png"),
  },
  {
    id: "new-4",
    title: "Gir cow dairy",
    subtitle: "Premium dairy products for subscription",
    kicker: "Premium",
    colors: ["#78350f", "#D97706"],
    image: require("../../assets/images/gir-cow.png"),
  },
  {
    id: "new-5",
    title: "Daily goodness",
    subtitle: "Explore more fresh products today",
    kicker: "Explore",
    colors: ["#3b0764", "#7C3AED"],
    image: require("../../assets/images/icon-cow.png"),
  },
];

type CatalogSlide = {
  id: string;
  title: string;
  subtitle: string;
  kicker: string;
  colors: string[];
  image: any;
};

type PaymentMethod = "wallet" | "online" | "cash_on_delivery";

type PaymentMethodSettings = {
  wallet: boolean;
  online: boolean;
  cash_on_delivery: boolean;
};

const DEFAULT_PAYMENT_METHODS: PaymentMethodSettings = {
  wallet: true,
  online: false,
  cash_on_delivery: false,

};

function getFirstEnabledPaymentMethod(
  settings: PaymentMethodSettings,
): PaymentMethod {
  if (settings.wallet) return "wallet";
  return "cash_on_delivery";
}

function normalizePaymentMethods(settings: any): PaymentMethodSettings {
  return {
    ...DEFAULT_PAYMENT_METHODS,
    ...(settings?.payment_methods || settings || {}),
    online: false,
  };
}

function canUseRazorpayNativeModule(): boolean {
  return Boolean(
    Constants.appOwnership !== "expo" &&
    (NativeModules.RNRazorpayCheckout || NativeModules.RazorpayCheckout),
  );
}

function getRazorpayContact(phone?: string): string | undefined {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits || undefined;
}

function openAddressRequired(router: ReturnType<typeof useRouter>) {
  router.push({
    pathname: "/address-book",
    params: {
      addressRequired: "1",
      returnTo: "catalog",
    },
  } as any);
}

function isAddressRequiredError(error: any) {
  return String(error?.message || error?.detail || "")
    .toLowerCase()
    .includes("delivery address");
}

function isCutoffError(error: any) {
  return String(error?.message || error?.detail || "")
    .toLowerCase()
    .includes("cut-off");
}

const SLIDE_GRADIENTS = [
  ["#123524", "#1f6f43"],
  ["#0f3c66", "#2563EB"],
  ["#14532d", "#16A34A"],
  ["#78350f", "#D97706"],
  ["#3b0764", "#7C3AED"],
];

function normalizeContentImage(img?: string) {
  if (!img) return null;
  if (img.startsWith("http") || img.startsWith("data:image")) {
    return { uri: img };
  }
  return { uri: `data:image/jpeg;base64,${img}` };
}

function mapContentToSlides(content: any[]): CatalogSlide[] {
  return (content || [])
    .flatMap((item, itemIndex) => {
      const images = Array.isArray(item?.images) ? item.images : [];
      return images.map((img: string, imageIndex: number) => ({
        id: `${item?.id || item?._id || itemIndex}-${imageIndex}`,
        title: item?.title || "Fresh dairy, every day",
        subtitle:
          item?.description || "Newly added products from trusted farms",
        kicker: "New Arrival",
        colors:
          SLIDE_GRADIENTS[(itemIndex + imageIndex) % SLIDE_GRADIENTS.length],
        image: normalizeContentImage(img),
      }));
    })
    .filter((slide) => Boolean(slide.image));
}

async function fetchCutoffsForProducts(
  products: any[],
  fallbackAdminId?: string | null,
): Promise<OrderCutoffRule[]> {
  const adminIds = Array.from(
    new Set(
      [fallbackAdminId, ...(products || []).map((product) => product?.admin_id)]
        .filter(Boolean)
        .map(String),
    ),
  );
  if (!adminIds.length) return [];
  const results = await Promise.all(
    adminIds.map((adminId) =>
      api.getCatalogOrderCutoffs(adminId).catch(() => []),
    ),
  );
  return results.flat();
}

async function fetchDeliveryWindowsForProducts(
  products: any[],
  fallbackAdminId?: string | null,
): Promise<DeliveryWindowRule[]> {
  const adminIds = Array.from(
    new Set(
      [fallbackAdminId, ...(products || []).map((product) => product?.admin_id)]
        .filter(Boolean)
        .map(String),
    ),
  );
  if (!adminIds.length) return [];
  const results = await Promise.all(
    adminIds.map((adminId) =>
      api.getCatalogDeliveryWindows(adminId).catch(() => []),
    ),
  );
  return results.flat();
}

// ─── Design tokens ─────────────────────────────────────────────────────────
const T = {
  bg: "#F9F8F6",
  surface: "#FFFFFF",
  border: "#EBEBEB",
  text: "#111111",
  muted: "#888888",
  faint: "#BBBBBB",
  accent: "#111111",
  amber: "#D97706",
  amberLight: "#FEF3C7",
  amberBorder: "#FDE68A",
  green: "#16A34A",
  greenLight: "#F0FDF4",
  red: "#DC2626",
  redLight: "#FEF2F2",
  orange: "#EA580C",
  orangeLight: "#FFF7ED",
  radius: { sm: 8, md: 12, lg: 16, xl: 20, full: 999 },
};

// ─── Data ──────────────────────────────────────────────────────────────────
const subscriptionPatterns = [
  { value: "daily", label: "Daily", icon: "sunny-outline", hint: "Every day" },
  {
    value: "alternate",
    label: "Alternate",
    icon: "repeat-outline",
    hint: "Every other day",
  },
  {
    value: "custom",
    label: "Custom",
    icon: "calendar-outline",
    hint: "Pick days",
  },
];

const weekDays = [
  { value: 0, label: "Mon" },
  { value: 1, label: "Tue" },
  { value: 2, label: "Wed" },
  { value: 3, label: "Thu" },
  { value: 4, label: "Fri" },
  { value: 5, label: "Sat" },
  { value: 6, label: "Sun" },
];

const DELIVERY_SLOTS = [
  {
    value: "morning",
    label: "Morning",
    time: "6 AM – 9 AM",
    icon: "sunny-outline",
  },
  {
    value: "afternoon",
    label: "Afternoon",
    time: "12 PM – 3 PM",
    icon: "partly-sunny-outline",
  },
  {
    value: "evening",
    label: "Evening",
    time: "5 PM – 8 PM",
    icon: "moon-outline",
  },
];

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAY_NAMES = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const CATEGORY_THEMES: Record<
  string,
  { bg: string; accent: string; icon: string }
> = {
  milk: { bg: "#EBF5FF", accent: "#2563EB", icon: "water" },
  dairy: { bg: "#FEF9EC", accent: "#CA8A04", icon: "ice-cream" },
  bakery: { bg: "#FEF2F2", accent: "#DC2626", icon: "pizza" },
  fruits: { bg: "#F0FDF4", accent: "#16A34A", icon: "nutrition" },
  vegetables: { bg: "#F0FDF4", accent: "#15803D", icon: "leaf" },
  essentials: { bg: "#F5F3FF", accent: "#7C3AED", icon: "basket" },
  other: { bg: "#F5F5F4", accent: "#57534E", icon: "cube" },
};

interface CartItem {
  id: string;
  product: any;
  quantity: number;
  pattern: string;
  customDays: number[];
}

function isUnavailable(p: any): boolean {
  return !p?.is_available || (p?.stock ?? 0) <= 0;
}
function quoteItems(cart: CartItem[]) {
  return cart
    .filter((i) => !isUnavailable(i.product))
    .map((i) => ({
      product_id: resolveProductId(i.product),
      quantity: i.quantity,
      price: i.product.price,
      amount: i.product.price * i.quantity,
    }));
}
function getPayableTotal(cart: CartItem[]): number {
  return cart
    .filter((i) => !isUnavailable(i.product))
    .reduce((s, i) => s + i.product.price * i.quantity, 0);
}
function clampToStock(product: any, qty: number): number {
  if (isUnavailable(product)) return qty; // quantity yaad rakho, stock aane par wapas mil jayegi
  return Math.max(1, Math.min(qty, product.stock ?? qty));
}

function isDairyProduct(p: any): boolean {
  return DAIRY_CATEGORIES.includes(p?.category?.toLowerCase());
}
const CATEGORY_ORDER = [
  "milk",
  "dairy",
  "bakery",
  "fruits",
  "vegetables",
  "essentials",
  "edible_oil",
  "ayurved",
  "water",
  "nursery",
  "gifting",
  "oil",
];

function categoryRank(category: string): number {
  const idx = CATEGORY_ORDER.indexOf(category?.toLowerCase());
  return idx === -1 ? CATEGORY_ORDER.length : idx;
}
function getCategoryTheme(cat: string) {
  return CATEGORY_THEMES[cat?.toLowerCase()] || CATEGORY_THEMES.other;
}
function formatUnit(unit: string): string {
  if (!unit) return "";
  const l = unit.toLowerCase().trim();

  // Match patterns like "500ml", "1l", "1litre", "250g", "1kg", "6 piece", "6pc" etc.
  const mlMatch = l.match(/^(\d+\.?\d*)\s*(ml|milliliter|millilitre)s?$/);
  const lMatch = l.match(/^(\d+\.?\d*)\s*(l|litre|litres|liter|liters)$/);
  const kgMatch = l.match(/^(\d+\.?\d*)\s*(kg|kilogram|kilograms)s?$/);
  const gMatch = l.match(/^(\d+\.?\d*)\s*(g|gram|grams)s?$/);
  const pcMatch = l.match(
    /^(\d+\.?\d*)\s*(pc|pcs|piece|pieces|unit|units|nos|no)s?$/,
  );

  if (mlMatch) return `${mlMatch[1]}ml`;
  if (lMatch) return `${lMatch[1]}L`;
  if (kgMatch) return `${kgMatch[1]}kg`;
  if (gMatch) return `${gMatch[1]}g`;
  if (pcMatch) return `${pcMatch[1]}pc`;

  // fallback: capitalize first letter
  return unit.charAt(0).toUpperCase() + unit.slice(1);
}
function patternLabel(p: string) {
  return (
    {
      daily: "Daily",
      alternate: "Alternate",
      custom: "Custom",
      buy_once: "Once",
    }[p] ?? p
  );
}
function formatDate(s: string): string {
  if (!s) return "";
  // Normalize: take just the date portion if a full ISO timestamp was passed
  const datePart = String(s).split("T")[0];
  const d = new Date(datePart + "T00:00:00");
  if (isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}
function dateToString(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const addDays = (s: string, n: number) => {
  const d = new Date(s + "T00:00:00");
  d.setDate(d.getDate() + n);
  return dateToString(d);
};

const P = {
  bg: "#FFF4E6",
  card: "#FFFAF3",
  border: "#FCE3C4",
  coral: "#FF8F6B",
  amber: "#FFD9A3",
  amberSoft: "#FFE8C7",
  brown: "#9A4F25",
  text: "#2B1A10",
  muted: "#8C7B6B",
};

const CADENCES = [
  {
    value: "weekly",
    label: "Weekly",
    hint: "On your chosen days/week",
    tag: "Multi",
  },
  {
    value: "monthly",
    label: "Monthly",
    hint: "On your chosen dates/month",
    tag: "Multi",
  },
] as const;

const WEEKDAY_CHOICES = weekDays;

function estimateDeliveryCount(
  pattern: string,
  start: string,
  end: string | null,
  custom: number[],
): number {
  if (!start) return 0;
  if (pattern === "buy_once") return 1;
  if (!end) return 30;
  const s = new Date(start + "T00:00:00"),
    e = new Date(end + "T00:00:00");
  let count = 0,
    cur = new Date(s),
    idx = 0;
  while (cur <= e) {
    const dow = cur.getDay() === 0 ? 6 : cur.getDay() - 1;
    if (pattern === "daily") count++;
    else if (pattern === "alternate" && idx % 2 === 0) count++;
    else if (pattern === "custom" && custom.includes(dow)) count++;
    cur.setDate(cur.getDate() + 1);
    idx++;
  }
  return count;
}

// ─── Mini Calendar ──────────────────────────────────────────────────────────
function MiniCalendar({
  startDate,
  endDate,
  onSelect,
  accentColor,
  minDate,
  isBuyOnce,
  rangeColor,
  multiDates,
  onToggleDate,
}: {
  startDate: string | null;
  endDate: string | null;
  onSelect: (s: string, e: string | null) => void;
  accentColor: string;
  minDate?: string;
  isBuyOnce?: boolean;
  rangeColor?: string;
  multiDates?: string[];
  onToggleDate?: (s: string) => void;
}) {
  const today = new Date();
  const init = startDate ? new Date(startDate + "T00:00:00") : today;
  const [yr, setYr] = useState(init.getFullYear());
  const [mo, setMo] = useState(init.getMonth());
  const [sel, setSel] = useState<"start" | "end">(startDate ? "end" : "start");

  const minObj = minDate ? new Date(minDate + "T00:00:00") : today;
  const daysInMonth = new Date(yr, mo + 1, 0).getDate();
  const firstDay = new Date(yr, mo, 1).getDay();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const ds = (day: number) => dateToString(new Date(yr, mo, day));
  const minStr = dateToString(minObj);

  const press = (day: number) => {
    const s = ds(day);
    if (s < minStr) return;
    // multi-select mode (monthly)
    if (onToggleDate) {
      onToggleDate(s);
      return;
    }
    if (isBuyOnce) {
      onSelect(s, s);
      return;
    }
    if (sel === "start" || !startDate) {
      onSelect(s, null);
      setSel("end");
    } else if (s < startDate) {
      onSelect(s, null);
      setSel("end");
    } else {
      onSelect(startDate, s);
      setSel("start");
    }
  };
  const prevMo = () =>
    mo === 0 ? (setMo(11), setYr((y) => y - 1)) : setMo((m) => m - 1);
  const nextMo = () =>
    mo === 11 ? (setMo(0), setYr((y) => y + 1)) : setMo((m) => m + 1);

  return (
    <View style={calS.wrap}>
      <View style={calS.header}>
        <TouchableOpacity onPress={prevMo} style={calS.nav}>
          <Ionicons name="chevron-back" size={15} color={T.muted} />
        </TouchableOpacity>
        <Text style={calS.title}>
          {MONTH_NAMES[mo]} {yr}
        </Text>
        <TouchableOpacity onPress={nextMo} style={calS.nav}>
          <Ionicons name="chevron-forward" size={15} color={T.muted} />
        </TouchableOpacity>
      </View>
      <View style={calS.names}>
        {DAY_NAMES.map((d) => (
          <Text key={d} style={calS.name}>
            {d}
          </Text>
        ))}
      </View>
      <View style={calS.grid}>
        {cells.map((day, i) => {
          if (!day) return <View key={`e-${i}`} style={calS.cell} />;
          const str = ds(day);
          const past = str < minStr;
          const isS = multiDates ? multiDates.includes(str) : startDate === str;
          const isE = multiDates ? false : endDate === str;
          const inR = !!(
            !multiDates &&
            startDate &&
            endDate &&
            str > startDate &&
            str < endDate
          );
          const isTod = str === dateToString(today);
          return (
            <TouchableOpacity
              key={`d-${day}`}
              style={[
                calS.cell,
                inR && [
                  calS.cellRange,
                  rangeColor
                    ? { backgroundColor: rangeColor, borderRadius: 8 }
                    : null,
                ],
                (isS || isE) && {
                  backgroundColor: accentColor,
                  borderRadius: 8,
                },
                past && { opacity: 0.25 },
              ]}
              onPress={() => !past && press(day)}
              activeOpacity={past ? 1 : 0.7}
            >
              <Text
                style={[
                  calS.day,
                  (isS || isE) && { color: "#fff", fontWeight: "800" },
                  isTod &&
                    !isS &&
                    !isE && { color: accentColor, fontWeight: "700" },
                ]}
              >
                {day}
              </Text>
              {isTod && !isS && !isE && (
                <View style={[calS.dot, { backgroundColor: accentColor }]} />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
      {(onToggleDate || !isBuyOnce) && (
        <View style={calS.hint}>
          <Text style={[calS.hintTxt, { color: accentColor }]}>
            {onToggleDate
              ? "Tap dates to select / unselect - can choose one or more dates"
              : sel === "start"
                ? "Tap to set start date"
                : "Tap to set end date (or skip)"}
          </Text>
        </View>
      )}
    </View>
  );
}

const calS = StyleSheet.create({
  wrap: { paddingBottom: 4 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  nav: {
    width: 30,
    height: 30,
    borderRadius: T.radius.sm,
    backgroundColor: "#F5F5F3",
    justifyContent: "center",
    alignItems: "center",
  },
  title: { fontSize: 13, fontWeight: "700", color: T.text, letterSpacing: 0.2 },
  names: { flexDirection: "row", marginBottom: 6 },
  name: {
    flex: 1,
    textAlign: "center",
    fontSize: 10,
    fontWeight: "600",
    color: T.faint,
  },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  cellRange: { backgroundColor: "#11111110" },
  day: { fontSize: 12, fontWeight: "500", color: T.text },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    position: "absolute",
    bottom: 4,
  },
  hint: { marginTop: 8 },
  hintTxt: { fontSize: 10, fontWeight: "600", textAlign: "center" },
});

// ─── Toast
function AddedToCartToast({
  visible,
  productName,
  isSubscription,
  message,
}: {
  visible: boolean;
  productName: string;
  isSubscription?: boolean;
  message?: string;
}) {
  const ty = useRef(new Animated.Value(60)).current;
  const op = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) {
      ty.setValue(60);
      op.setValue(0);
      Animated.parallel([
        Animated.spring(ty, {
          toValue: 0,
          useNativeDriver: true,
          damping: 16,
          stiffness: 200,
        }),
        Animated.timing(op, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(ty, {
          toValue: 60,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(op, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[toastS.wrap, { opacity: op, transform: [{ translateY: ty }] }]}
    >
      <View
        style={[
          toastS.dot,
          { backgroundColor: isSubscription ? T.amber : T.green },
        ]}
      />
      <Text style={toastS.txt}>
        <Text style={{ fontWeight: "700" }}>{productName}</Text>
        {message ?? (isSubscription ? " subscribed" : " added")}
      </Text>
    </Animated.View>
  );
}
const toastS = StyleSheet.create({
  wrap: {
    position: "absolute",
    bottom: 100,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: T.text,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: T.radius.full,
    zIndex: 999,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  txt: { fontSize: 13, color: "#fff", fontWeight: "500" },
});

// ─── Modals ─────────────────────────────────────────────────────────────────
function AnimCard({
  visible,
  children,
}: {
  visible: boolean;
  children: React.ReactNode;
}) {
  const sc = useRef(new Animated.Value(0.92)).current;
  const op = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) {
      sc.setValue(0.92);
      op.setValue(0);
      Animated.parallel([
        Animated.spring(sc, {
          toValue: 1,
          useNativeDriver: true,
          damping: 15,
          stiffness: 200,
        }),
        Animated.timing(op, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
      Vibration.vibrate([0, 50, 30, 60]);
    }
  }, [visible]);
  return (
    <Animated.View
      style={[mBase.card, { opacity: op, transform: [{ scale: sc }] }]}
    >
      {children}
    </Animated.View>
  );
}

function SuccessModal({
  visible,
  itemCount,
  isSubscription,
  onClose,
}: {
  visible: boolean;
  itemCount: number;
  isSubscription?: boolean;
  onClose: () => void;
}) {
  const color = isSubscription ? T.amber : T.green;
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={mBase.overlay}>
        <AnimCard visible={visible}>
          <View
            style={[
              mBase.iconRing,
              { borderColor: color + "30", backgroundColor: color + "12" },
            ]}
          >
            <Ionicons
              name={isSubscription ? "repeat" : "checkmark"}
              size={24}
              color={color}
            />
          </View>
          <Text style={mBase.title}>
            {isSubscription ? "Subscribed" : "Order Placed"}
          </Text>
          <Text style={mBase.sub}>
            {isSubscription
              ? "Delivery scheduled as configured."
              : `${itemCount} item${itemCount > 1 ? "s" : ""} confirmed.`}
          </Text>
          <TouchableOpacity
            style={[mBase.btn, { backgroundColor: color }]}
            onPress={onClose}
          >
            <Text style={mBase.btnTxt}>Done</Text>
          </TouchableOpacity>
        </AnimCard>
      </View>
    </Modal>
  );
}

function InfoModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={mBase.overlay}>
        <AnimCard visible={visible}>
          <View
            style={[
              mBase.iconRing,
              { borderColor: T.amberBorder, backgroundColor: T.amberLight },
            ]}
          >
            <Ionicons name="calendar-outline" size={22} color={T.amber} />
          </View>
          <Text style={mBase.title}>Select Days</Text>
          <Text style={mBase.sub}>
            Choose at least one delivery day for your custom schedule.
          </Text>
          <TouchableOpacity
            style={[mBase.btn, { backgroundColor: T.amber }]}
            onPress={onClose}
          >
            <Text style={mBase.btnTxt}>Got it</Text>
          </TouchableOpacity>
        </AnimCard>
      </View>
    </Modal>
  );
}

function WalletErrorModal({
  visible,
  walletBalance,
  orderTotal,
  onClose,
  onAddMoney,
}: {
  visible: boolean;
  walletBalance: number;
  orderTotal: number;
  onClose: () => void;
  onAddMoney: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={mBase.overlay}>
        <AnimCard visible={visible}>
          <View
            style={[
              mBase.iconRing,
              { borderColor: "#FDBA74", backgroundColor: T.orangeLight },
            ]}
          >
            <Ionicons name="wallet-outline" size={22} color={T.orange} />
          </View>
          <Text style={mBase.title}>Low Balance</Text>
          <Text style={mBase.sub}>
            Wallet{" "}
            <Text style={{ fontWeight: "800", color: T.orange }}>
              ₹{walletBalance.toFixed(2)}
            </Text>{" "}
            · Order{" "}
            <Text style={{ fontWeight: "800", color: T.text }}>
              ₹{orderTotal.toFixed(2)}
            </Text>
            {"\n"}Please recharge to continue.
          </Text>
          <TouchableOpacity
            style={[mBase.btn, { backgroundColor: T.orange }]}
            onPress={onAddMoney}
          >
            <View style={mBase.btnContent}>
              <Ionicons name="add-circle-outline" size={18} color="#fff" />
              <Text style={mBase.btnTxt}>Add Money</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={mBase.cancelBtn} onPress={onClose}>
            <Text style={mBase.cancelBtnTxt}>Not now</Text>
          </TouchableOpacity>
        </AnimCard>
      </View>
    </Modal>
  );
}

const mBase = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.48)",
    justifyContent: "center",
    alignItems: "center",
    padding: 36,
  },
  card: {
    backgroundColor: T.surface,
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingVertical: 32,
    width: "100%",
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 28,
    elevation: 12,
  },
  iconRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  btnContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  cancelBtn: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 2 },
  cancelBtnTxt: { fontSize: 13, fontWeight: "700", color: T.muted },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: T.text,
    marginBottom: 6,
    letterSpacing: -0.4,
    textAlign: "center",
  },
  sub: {
    fontSize: 13,
    color: T.muted,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  btn: {
    width: "100%",
    paddingVertical: 14,
    borderRadius: T.radius.md,
    alignItems: "center",
  },
  btnTxt: { fontSize: 15, fontWeight: "700", color: "#fff" },
});
// ─── Subscription Sheet ─────────────────────────────────────────────────────
function SubscriptionSheet({
  visible,
  subscriptions,
  onClose,
  onCancel,
  cancelling,
}: {
  visible: boolean;
  subscriptions: any[];
  onClose: () => void;
  onCancel: (id: string) => void;
  cancelling: string | null;
}) {
  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={ssS.overlay}>
        <View style={ssS.sheet}>
          <View style={ssS.handle} />
          <View style={ssS.header}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Text style={ssS.title}>Subscriptions</Text>
              {subscriptions.length > 0 && (
                <View style={ssS.badge}>
                  <Text style={ssS.badgeTxt}>{subscriptions.length}</Text>
                </View>
              )}
            </View>
            <TouchableOpacity onPress={onClose} style={ssS.closeBtn}>
              <Ionicons name="close" size={15} color={T.muted} />
            </TouchableOpacity>
          </View>
          {subscriptions.length === 0 ? (
            <View style={ssS.empty}>
              <Ionicons name="repeat-outline" size={36} color={T.faint} />
              <Text style={ssS.emptyTxt}>No active subscriptions</Text>
            </View>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24 }}
            >
              {subscriptions.map((sub) => {
                const firstItem = sub.items?.[0];
                const productName =
                  firstItem?.product?.name ?? sub.product?.name ?? "Product";
                const productCategory =
                  firstItem?.product?.category ??
                  sub.product?.category ??
                  "dairy";
                const displayQty =
                  sub.total_quantity ??
                  firstItem?.quantity ??
                  sub.quantity ??
                  1;
                const displayAmount =
                  sub.total_amount ?? firstItem?.amount ?? sub.amount ?? 0;
                const theme = getCategoryTheme(productCategory);
                return (
                  <View key={sub.id} style={ssS.item}>
                    <View style={[ssS.icon, { backgroundColor: theme.bg }]}>
                      <Ionicons
                        name={theme.icon as any}
                        size={15}
                        color={theme.accent}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={ssS.name} numberOfLines={1}>
                        {productName}
                      </Text>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <Text style={ssS.pattern}>
                          {patternLabel(sub.pattern)}
                        </Text>
                        <Text style={ssS.meta}>Qty {displayQty}</Text>
                        <Text style={ssS.meta}>
                          ₹{displayAmount.toFixed(2)}
                        </Text>
                      </View>
                      {sub.start_date && (
                        <Text style={ssS.date}>
                          {formatDate(sub.start_date)}
                          {sub.end_date
                            ? ` → ${formatDate(sub.end_date)}`
                            : " · Ongoing"}
                        </Text>
                      )}
                    </View>
                    <TouchableOpacity
                      style={[
                        ssS.cancelBtn,
                        cancelling === sub.id && { opacity: 0.4 },
                      ]}
                      onPress={() => onCancel(sub.id)}
                      disabled={cancelling === sub.id}
                    >
                      <Text style={ssS.cancelTxt}>
                        {cancelling === sub.id ? "…" : "Cancel"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}
const ssS = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 36,
    maxHeight: "80%",
  },
  handle: {
    width: 36,
    height: 3,
    backgroundColor: T.border,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 18,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  title: { fontSize: 17, fontWeight: "800", color: T.text },
  badge: {
    backgroundColor: T.amber,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  badgeTxt: { fontSize: 10, fontWeight: "800", color: "#fff" },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: T.radius.sm,
    backgroundColor: "#F5F5F3",
    justifyContent: "center",
    alignItems: "center",
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: T.radius.sm,
    justifyContent: "center",
    alignItems: "center",
  },
  name: { fontSize: 13, fontWeight: "700", color: T.text },
  pattern: {
    fontSize: 10,
    fontWeight: "700",
    color: T.amber,
    backgroundColor: T.amberLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  meta: { fontSize: 11, color: T.muted, fontWeight: "600" },
  date: { fontSize: 10, color: T.faint, fontWeight: "500" },
  cancelBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: T.radius.sm,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: T.redLight,
  },
  cancelTxt: { fontSize: 10, fontWeight: "700", color: T.red },
  empty: { alignItems: "center", paddingVertical: 44, gap: 8 },
  emptyTxt: { fontSize: 14, fontWeight: "600", color: T.faint },
});

// ─── Product Card ───────────────────────────────────────────────────────────
function ProductCard({
  product,
  onOpenDetails,
  onSubscribe,
  onAddToCart,
  cartQty,
  cutoffRule,
  deliveryWindow,
  rating,
  compact = false,
  isWishlisted = false,
  onToggleWishlist,
}: {
  product: any;
  onOpenDetails: () => void;
  onSubscribe: (qty: number) => void;
  onAddToCart: (qty: number) => void;
  onBuyOnce?: () => void; // no longer used by the card
  cartQty: number;
  cutoffRule?: OrderCutoffRule | null;
  deliveryWindow?: DeliveryWindowRule | null;
  rating?: { average: number; total: number } | null;
  compact?: boolean;
  isWishlisted?: boolean;
  onToggleWishlist?: () => void;
}) {
  const theme = getCategoryTheme(product.category);
  const isDairy = isDairyProduct(product) || isServiceProduct(product);
  const noStock = !product.is_available || productStock(product) === 0;

  const purchaseType = product.purchase_type || "both";
  const canOnce = purchaseType === "one_time" || purchaseType === "both";
  const canSub =
    purchaseType === "subscription" || (purchaseType === "both" && isDairy);

  const [mode, setMode] = useState<"once" | "sub">(canOnce ? "once" : "sub");
  const [qty, setQty] = useState(1);
  const isSub = mode === "sub" && canSub;
  const maxQty = productStock(product, Infinity);

  const cardW = CARD_WIDTH;
  const imgW = cardW - 2;
  const imgH = 100;

  const basePrice = Number(product.price) || 0;
  const discountPct = Number(product.subscription_discount_percent) || 0;
  const subPrice =
    discountPct > 0 ? basePrice * (1 - discountPct / 100) : basePrice;
  const shownPrice = isSub ? subPrice : basePrice;
  const money = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;

  const images = [product.image, ...(product.images || [])].filter(
    Boolean,
  ) as string[];
  const [imgIndex, setImgIndex] = useState(0);

  const cutoffText = getOrderCutoffBadgeText(cutoffRule);
  const cutoffPassed = isOrderCutoffPassed(cutoffRule);
  const deliveryText = getDeliveryWindowBadgeText(deliveryWindow);

  const desc = String(
    product.short_description || product.description || "",
  ).trim();
  const subLine = [desc, formatUnit(product.unit)].filter(Boolean).join(" · ");

  const stop = (e: any) => e?.stopPropagation?.();

  return (
    <TouchableOpacity
      style={[
        cardS.card,
        { width: cardW },
        cutoffText && cardS.cutoffCard,
        cutoffPassed && cardS.cutoffCardBlocked,
      ]}
      activeOpacity={0.92}
      onPress={onOpenDetails}
    >
      {/* ── Image ── */}
      <View style={[cardS.imgBox, { backgroundColor: theme.bg }]}>
        {images.length > 0 ? (
          <>
            <ScrollView
              horizontal
              pagingEnabled
              nestedScrollEnabled
              showsHorizontalScrollIndicator={false}
              style={{ width: imgW, height: imgH }}
              onMomentumScrollEnd={(e) =>
                setImgIndex(Math.round(e.nativeEvent.contentOffset.x / imgW))
              }
            >
              {images.map((uri, i) => (
                <TouchableWithoutFeedback key={i} onPress={onOpenDetails}>
                  <Image
                    source={{ uri }}
                    style={{ width: imgW, height: imgH }}
                    resizeMode="cover"
                  />
                </TouchableWithoutFeedback>
              ))}
            </ScrollView>
            {images.length > 1 && (
              <View style={cardS.imgDots} pointerEvents="none">
                {images.map((_, i) => (
                  <View
                    key={i}
                    style={[cardS.imgDot, i === imgIndex && cardS.imgDotActive]}
                  />
                ))}
              </View>
            )}
          </>
        ) : (
          <View
            style={[cardS.iconBox, { backgroundColor: theme.accent + "18" }]}
          >
            <Ionicons name={theme.icon as any} size={34} color={theme.accent} />
          </View>
        )}

        <View style={cardS.badgeSlot} pointerEvents="none">
          <NewProductBadge product={product} />
        </View>

        <TouchableOpacity
          style={cardS.heartBtn}
          activeOpacity={0.8}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          onPress={(e) => {
            stop(e);
            onToggleWishlist?.();
          }}
        >
          <Ionicons
            name={isWishlisted ? "heart" : "heart-outline"}
            size={18}
            color={isWishlisted ? "#EF4444" : "#333"}
          />
        </TouchableOpacity>

        {rating && rating.total > 0 ? (
          <View style={cardS.imgRating} pointerEvents="none">
            <Ionicons name="star" size={9} color="#FBBF24" />
            <Text style={cardS.imgRatingTxt}>{rating.average.toFixed(1)}</Text>
          </View>
        ) : null}

        {noStock && (
          <View style={cardS.oosBadge}>
            <Text style={cardS.oosTxt}>Out of stock</Text>
          </View>
        )}
        {!noStock && cartQty > 0 && (
          <View style={cardS.cartBadge}>
            <Ionicons name="cart" size={10} color="#fff" />
            <Text style={cardS.cartBadgeTxt}>{cartQty} in cart</Text>
          </View>
        )}
      </View>

      {/* ── Body ── */}
      <View style={cardS.body}>
        <View style={cardS.titleRow}>
          <Text style={cardS.name} numberOfLines={1}>
            {product.name}
          </Text>
          <View style={cardS.priceCol}>
            <Text style={cardS.price}>{money(shownPrice)}</Text>
            {isSub && discountPct > 0 && (
              <Text style={cardS.oldPrice}>{money(basePrice)}</Text>
            )}
          </View>
        </View>

        {cutoffText ? (
          <Text
            style={[cardS.metaTxt, cutoffPassed && { color: T.red }]}
            numberOfLines={1}
          >
            {cutoffText}
          </Text>
        ) : deliveryText ? (
          <Text style={[cardS.metaTxt, { color: T.green }]} numberOfLines={1}>
            {deliveryText}
          </Text>
        ) : null}

        {canOnce && canSub && (
          <View style={cardS.toggle}>
            <TouchableOpacity
              style={[cardS.opt, !isSub && cardS.optActive]}
              activeOpacity={0.85}
              onPress={(e) => {
                stop(e);
                setMode("once");
              }}
            >
              <Text style={cardS.optTitle} numberOfLines={1}>
                One-time
              </Text>
              <Text style={cardS.optSub} numberOfLines={1}>
                {money(basePrice)}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[cardS.opt, isSub && cardS.optActive]}
              activeOpacity={0.85}
              onPress={(e) => {
                stop(e);
                setMode("sub");
              }}
            >
              <Text style={cardS.optTitle} numberOfLines={1}>
                Subscribe
              </Text>
              <Text style={cardS.optSub} numberOfLines={1}>
                {money(subPrice)}
                {discountPct > 0 ? ` · -${discountPct}%` : ""}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ── Actions ── */}
      <View style={cardS.actions}>
        {noStock ? (
          <View style={[cardS.mainBtn, cardS.mainBtnOff]}>
            <Text style={cardS.mainBtnOffTxt}>Out of Stock</Text>
          </View>
        ) : (
          <>
            <View style={cardS.stepper}>
              <TouchableOpacity
                hitSlop={8}
                onPress={(e) => {
                  stop(e);
                  setQty((q) => Math.max(1, q - 1));
                }}
              >
                <Ionicons name="remove" size={12} color={T.text} />
              </TouchableOpacity>
              <Text style={cardS.stepNum}>{qty}</Text>
              <TouchableOpacity
                hitSlop={8}
                onPress={(e) => {
                  stop(e);
                  if (qty >= maxQty) {
                    alert(`Only ${maxQty} available`);
                    return;
                  }
                  setQty((q) => q + 1);
                }}
              >
                <Ionicons name="add" size={12} color={T.text} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={cardS.mainBtn}
              activeOpacity={0.85}
              onPress={(e) => {
                stop(e);
                if (isSub) onSubscribe(qty);
                else onAddToCart(qty);
              }}
            >
              <Ionicons
                name={isSub ? "repeat" : "cart-outline"}
                size={12}
                color="#fff"
              />
              <Text style={cardS.mainBtnTxt} numberOfLines={1}>
                {isSub ? "Subscribe" : "Add"}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </TouchableOpacity>
  );
}

const cardS = StyleSheet.create({
  card: {
    backgroundColor: T.surface,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "transparent",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cutoffCard: { borderColor: T.amberBorder },
  cutoffCardBlocked: { borderColor: "#FECACA" },
  imgBox: { height: 100, justifyContent: "center", alignItems: "center" },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  badgeSlot: {
    position: "absolute",
    top: 6,
    left: 6,
    maxWidth: "65%",
    zIndex: 2,
  },
  heartBtn: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  imgRating: {
    position: "absolute",
    top: 34,
    right: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  imgRatingTxt: { fontSize: 9.5, fontWeight: "800", color: "#fff" },
  oosBadge: {
    position: "absolute",
    bottom: 5,
    left: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
  },
  oosTxt: { color: "#fff", fontSize: 8, fontWeight: "700" },
  cartBadge: {
    position: "absolute",
    bottom: 5,
    left: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: Colors.primary,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
  },
  cartBadgeTxt: { color: "#fff", fontSize: 8, fontWeight: "800" },
  imgDots: {
    position: "absolute",
    bottom: 5,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 4,
  },
  imgDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  imgDotActive: { backgroundColor: "#fff", width: 12 },

  body: { paddingHorizontal: 8, paddingTop: 8, gap: 4 },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  name: { flex: 1, fontSize: 12, fontWeight: "700", color: T.text },
  priceCol: { alignItems: "flex-end" },
  price: { fontSize: 15, fontWeight: "900", color: T.text },
  oldPrice: {
    fontSize: 9.5,
    color: T.faint,
    textDecorationLine: "line-through",
  },
  metaTxt: { fontSize: 9, fontWeight: "700", color: T.amber },

  toggle: {
    flexDirection: "row",
    gap: 2,
    padding: 2,
    borderRadius: 8,
    backgroundColor: "#F4F2EE",
  },
  opt: {
    flex: 1,
    paddingVertical: 3,
    paddingHorizontal: 5,
    borderRadius: 6,
  },
  optActive: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E6E2D9",
  },
  optTitle: { fontSize: 9.5, fontWeight: "800", color: T.text },
  optSub: { fontSize: 9, color: T.muted, marginTop: 1 },

  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 8,
    paddingTop: 6,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: 58,
    height: 28,
    paddingHorizontal: 7,
    borderRadius: 10,
    backgroundColor: "#F4F2EE",
    borderWidth: 1,
    borderColor: T.border,
  },
  stepNum: { fontSize: 12, fontWeight: "800", color: T.text },
  mainBtn: {
    flex: 1,
    height: 28,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingHorizontal: 4,
    backgroundColor: Colors.primary,
  },
  mainBtnTxt: {
    fontSize: 10.5,
    fontWeight: "800",
    color: "#fff",
    flexShrink: 1,
  },
  mainBtnOff: { backgroundColor: "#E9E7E3" },
  mainBtnOffTxt: { fontSize: 10, fontWeight: "800", color: T.faint },
});

// ─── Category Section
function CategorySection({
  value,
  label,
  items,
  onBuyOnce,
  onSubscribe,
  onAddToCart,
  onOpenDetails,
  cart,
  cutoffRules,
  deliveryWindows,
  ratings,
  expanded = false,
  onViewAll,
  wishlistIds,
  onToggleWishlist,
}: {
  value: string;
  label: string;
  items: any[];
  onBuyOnce: (i: any) => void;
  onSubscribe: (i: any, qty?: number) => void;
  onAddToCart: (i: any, qty?: number) => void;
  onOpenDetails: (i: any) => void;
  cart: CartItem[];
  cutoffRules: OrderCutoffRule[];
  deliveryWindows: DeliveryWindowRule[];
  ratings: Record<string, { average: number; total: number }>;
  expanded?: boolean;
  onViewAll?: () => void;
  wishlistIds: Set<string>;
  onToggleWishlist: (p: any) => void;
}) {
  const theme = getCategoryTheme(value);
  return (
    <View style={secS.section}>
      <View style={secS.header}>
        <View style={[secS.dot, { backgroundColor: theme.accent }]} />
        <Text style={[secS.title, { flexShrink: 1 }]} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[secS.count, { color: theme.accent }]}>
          {items.length}
        </Text>
        {onViewAll && (
          <TouchableOpacity
            onPress={onViewAll}
            accessibilityRole="button"
            style={{ marginLeft: "auto", paddingVertical: 8, paddingLeft: 10 }}
          >
            <Text
              style={{ color: Colors.primary, fontSize: 12, fontWeight: "700" }}
            >
              View All
            </Text>
          </TouchableOpacity>
        )}
      </View>
      <ScrollView
        horizontal={!expanded}
        scrollEnabled={!expanded}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          secS.list,
          !expanded && { flexWrap: "nowrap", paddingBottom: 4 },
        ]}
      >
        {(expanded ? items : items.slice(0, 10)).map((item) => {
          const qty = cart
            .filter((c) => c.product.id === item.id)
            .reduce((s, c) => s + c.quantity, 0);
          return (
            <ProductCard
              key={item.id?.toString()}
              product={item}
              compact={!expanded}
              cartQty={qty}
              onOpenDetails={() => onOpenDetails(item)}
              onBuyOnce={() => onBuyOnce(item)}
              onSubscribe={(qty) => onSubscribe(item, qty)}
              onAddToCart={(qty) => onAddToCart(item, qty)}
              cutoffRule={getOrderCutoffForProduct(item, cutoffRules)}
              deliveryWindow={getDeliveryWindowForProduct(
                item,
                deliveryWindows,
              )}
              rating={ratings[String(resolveProductId(item))] || null}
              isWishlisted={[item.id, item._id, item.product_id].some(
                (x) => x && wishlistIds.has(String(x)),
              )}
              onToggleWishlist={() => onToggleWishlist(item)}
            />
          );
        })}
      </ScrollView>
    </View>
  );
}
const secS = StyleSheet.create({
  section: { marginTop: 16 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  title: {
    fontSize: 14,
    fontWeight: "800",
    color: T.text,
    letterSpacing: -0.2,
  },
  count: { fontSize: 11, fontWeight: "700", opacity: 0.6 },
  subPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: T.amberLight,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  subPillTxt: { fontSize: 9, fontWeight: "700", color: T.amber },
  list: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GRID_GAP,
    paddingHorizontal: GRID_PADDING,
  },
});

// ─── Quick Add Modal ────────────────────────────────────────────────────────
function QuickAddModal({
  visible,
  product,
  walletBalance,
  onClose,
  onConfirm,
  submitting,
}: {
  visible: boolean;
  product: any;
  walletBalance: number;
  onClose: () => void;
  onConfirm: (qty: number) => void;
  submitting: boolean;
}) {
  const [qty, setQty] = useState(1);
  const theme = getCategoryTheme(product?.category);
  const total = (product?.price ?? 0) * qty;
  const ok = walletBalance >= total;

  useEffect(() => {
    if (visible) setQty(1);
  }, [visible]);
  if (!product) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={sheetS.overlay}>
        <View style={sheetS.sheet}>
          <View style={sheetS.handle} />
          <View style={[sheetS.prodRow, { backgroundColor: theme.bg }]}>
            {product.image ? (
              <Image
                source={{ uri: product.image }}
                style={sheetS.prodImg}
                resizeMode="cover"
              />
            ) : (
              <View
                style={[
                  sheetS.prodIcon,
                  { backgroundColor: theme.accent + "20" },
                ]}
              >
                <Ionicons
                  name={theme.icon as any}
                  size={22}
                  color={theme.accent}
                />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={sheetS.prodName}>{product.name}</Text>
              <Text style={[sheetS.prodPrice, { color: theme.accent }]}>
                ₹{product.price} · {formatUnit(product.unit)}
              </Text>
            </View>
            <TouchableOpacity style={sheetS.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={14} color={T.muted} />
            </TouchableOpacity>
          </View>

          <View style={qS.label}>
            <Ionicons name="bag-check-outline" size={12} color={T.muted} />
            <Text style={qS.labelTxt}>One-time purchase</Text>
          </View>

          <View style={sheetS.divider} />

          <Text style={sheetS.sectionLabel}>Quantity</Text>
          <View style={sheetS.qtyRow}>
            <TouchableOpacity
              style={sheetS.qtyBtn}
              onPress={() => setQty((q) => Math.max(1, q - 1))}
            >
              <Ionicons name="remove" size={15} color={T.text} />
            </TouchableOpacity>
            <View style={sheetS.qtyVal}>
              <Text style={sheetS.qtyNum}>{qty}</Text>
              <Text style={[sheetS.qtyUnit, { color: theme.accent }]}>
                {formatUnit(product.unit)}
              </Text>
            </View>
            <TouchableOpacity
              style={[sheetS.qtyBtn, { backgroundColor: theme.accent }]}
              onPress={() => {
                const m = productStock(product, Infinity);
                if (qty >= m) {
                  alert(`Only ${m} available`);
                  return;
                }
                setQty((q) => q + 1);
              }}
            >
              <Ionicons name="add" size={15} color="#fff" />
            </TouchableOpacity>
          </View>

          <View style={qS.summary}>
            <View style={qS.row}>
              <Text style={qS.label2}>Total</Text>
              <Text style={[qS.val, { color: theme.accent }]}>
                ₹{total.toFixed(2)}
              </Text>
            </View>
            <View style={[qS.divLine]} />
            <View style={qS.row}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
              >
                <Ionicons
                  name="wallet-outline"
                  size={12}
                  color={ok ? T.green : T.orange}
                />
                <Text style={qS.label2}>Wallet</Text>
              </View>
              <Text style={[qS.val, { color: ok ? T.green : T.orange }]}>
                ₹{walletBalance.toFixed(2)}
              </Text>
            </View>
          </View>

          <View style={{ height: 16 }} />
          <Button
            title={
              submitting ? "Adding…" : `Add to Cart · ₹${total.toFixed(2)}`
            }
            onPress={() => onConfirm(qty)}
            loading={submitting}
          />
          <View style={{ height: 16 }} />
        </View>
      </View>
    </Modal>
  );
}
const qS = StyleSheet.create({
  label: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    marginBottom: 2,
  },
  labelTxt: { fontSize: 11, fontWeight: "600", color: T.muted },
  summary: {
    backgroundColor: "#F7F6F4",
    borderRadius: T.radius.md,
    padding: 14,
    marginTop: 4,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  label2: { fontSize: 12, color: T.muted, fontWeight: "600" },
  val: { fontSize: 15, fontWeight: "800" },
  divLine: { height: 1, backgroundColor: T.border, marginVertical: 10 },
});

// ─── Subscribe Modal
function StepPills({ step, total }: { step: number; total: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 4 }}>
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          style={{
            height: 6,
            width: i === step - 1 ? 22 : 6,
            borderRadius: 3,
            backgroundColor: i === step - 1 ? P.coral : P.amber,
          }}
        />
      ))}
    </View>
  );
}

function SubscribeModal({
  visible,
  product,
  initialQty,
  walletBalance,
  paymentMethods,
  cutoffRules,
  tomorrow,
  onClose,
  onBrowseCoupons,
  onSuccess,
  onToast,
}: {
  visible: boolean;
  product: any;
  initialQty?: number;
  walletBalance: number;
  paymentMethods: PaymentMethodSettings;
  cutoffRules: OrderCutoffRule[];
  tomorrow: string;
  onClose: () => void;
  onBrowseCoupons: () => void;
  onSuccess: (refresh: () => void) => void;
  onToast: (n: string, s: boolean) => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [qty, setQty] = useState(1);
  const [pattern, setPattern] = useState("daily");
  const [customMode, setCustomMode] = useState<"weekly" | "monthly">("weekly");
  const [weeklyDays, setWeeklyDays] = useState<number[]>([0]); // 0 = Mon … 6 = Sun
  const [monthDates, setMonthDates] = useState<string[]>([tomorrow]);
  const [slot, setSlot] = useState("morning");
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("wallet");
  const [submitting, setSubmitting] = useState(false);

  const isCustom = pattern === "custom";
  const isMonthly = isCustom && customMode === "monthly";
  const unitPrice = product?.price ?? 0;

  const toggleWeekDay = (v: number) =>
    setWeeklyDays((p) =>
      p.includes(v)
        ? p.filter((d) => d !== v)
        : [...p, v].sort((a, b) => a - b),
    );
  const toggleMonthDate = (s: string) =>
    setMonthDates((p) =>
      p.includes(s) ? p.filter((d) => d !== s) : [...p, s].sort(),
    );
  // day-of-month numbers sent to the server (unique, sorted)
  const monthDays = [
    ...new Set(monthDates.map((d) => Number(d.slice(8, 10)))),
  ].sort((a, b) => a - b);

  const loyalty = useLoyaltyQuote(
    product
      ? [
          {
            product_id: resolveProductId(product),
            quantity: qty,
            price: unitPrice,
            amount: unitPrice * qty,
          },
        ]
      : [],
  );
  const total = loyalty.data?.total ?? unitPrice * qty;
  const subtotal = unitPrice * qty;
  const discount = Math.max(0, subtotal - total);
  const canAfford = walletBalance >= total;

  // What actually gets sent to the server
  const effStart = isCustom
    ? isMonthly
      ? ([...monthDates].sort()[0] ?? tomorrow)
      : tomorrow
    : startDate;
  const effEnd = isCustom ? null : endDate;
  const deliveries = !effStart
    ? 0
    : isMonthly
      ? monthDays.length
      : estimateDeliveryCount(
          isCustom ? "custom" : pattern,
          effStart,
          effEnd ?? addDays(effStart, 29),
          isCustom ? weeklyDays : [],
        );

  const prevVisibleRef = useRef(false);
  const preserveCouponDraft = useRef(false);

  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      if (preserveCouponDraft.current) {
        preserveCouponDraft.current = false;
        prevVisibleRef.current = visible;
        return;
      }
      setStep(1);
      setQty(initialQty ?? 1);
      setPattern("daily");
      setCustomMode("weekly");
      setWeeklyDays([0]);
      setMonthDates([tomorrow]);
      setSlot(isServiceProduct(product) ? "06:00-07:00" : "morning");
      setStartDate(tomorrow);
      setEndDate(null);
      setPaymentMethod(getFirstEnabledPaymentMethod(paymentMethods));
    }
    prevVisibleRef.current = visible;
  }, [visible, tomorrow]);

  useEffect(() => {
    if (!visible) return;
    setPaymentMethod((current) =>
      paymentMethods[current]
        ? current
        : getFirstEnabledPaymentMethod(paymentMethods),
    );
  }, [paymentMethods, visible]);

  const changeQty = (delta: number) => {
    if (delta > 0) {
      const m = productStock(product, Infinity);
      if (qty >= m) {
        alert(`Only ${m} available`);
        return;
      }
    }
    setQty((q) => Math.max(1, q + delta));
  };

  const goNext = () => {
    if (step === 2 && !isCustom && !startDate) {
      alert("Please select a start date.");
      return;
    }
    if (step === 2 && isCustom && !isMonthly && weeklyDays.length === 0) {
      alert("Please select at least one day.");
      return;
    }
    if (step === 2 && isMonthly && monthDates.length === 0) {
      alert("Please select at least one date.");
      return;
    }
    setStep((s) => (s < 3 ? ((s + 1) as 2 | 3) : s));
  };

  const scheduleLabel = isCustom
    ? isMonthly
      ? `Monthly · ${monthDays.join(", ")}`
      : `Weekly · ${weeklyDays.map((d) => weekDays[d].label).join(", ")}`
    : (subscriptionPatterns.find((p) => p.value === pattern)?.label ?? pattern);
  const slotMeta = DELIVERY_SLOTS.find((s) => s.value === slot);
  const slotLabel = isServiceProduct(product)
    ? slot
    : (slotMeta?.label ?? slot);

  const confirm = async () => {
    if (
      !requireCustomerName(user?.name, () => {
        onClose();
        router.push("/(customer)/edit-profile" as any);
      })
    )
      return;
    if (!product) return;
    if (!loyalty.ready) {
      Alert.alert(
        "Check total",
        loyalty.error || "Please wait while pricing is calculated.",
      );
      return;
    }
    const cutoffRule = getOrderCutoffForProduct(product, cutoffRules);
    if (cutoffRule && isOrderCutoffPassed(cutoffRule)) {
      Alert.alert(
        "Order cut-off time passed",
        getOrderCutoffBlockedMessage(product, cutoffRule),
        [{ text: "Got it" }],
      );
      return;
    }
    if (!paymentMethods[paymentMethod]) {
      Alert.alert(
        "Payment method unavailable",
        "Please choose another payment method for this farm.",
      );
      return;
    }
    if (!hasCompleteDeliveryAddress(user?.address)) {
      Alert.alert(
        "Delivery address required",
        "Please add your complete delivery address before choosing payment.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Add Address",
            onPress: () => {
              onClose();
              openAddressRequired(router);
            },
          },
        ],
      );
      return;
    }
    if (paymentMethod === "wallet" && !canAfford) {
      alert(
        paymentMethods.online
          ? "Insufficient wallet balance. Please choose online payment or recharge wallet."
          : "Insufficient wallet balance. Please recharge wallet.",
      );
      return;
    }
    if (paymentMethod === "online" && !canUseRazorpayNativeModule()) {
      Alert.alert(
        "Development build needed",
        "Online payments cannot run inside Expo Go. Please use the installed development build, or choose another payment method.",
      );
      return;
    }
    if (!effStart) {
      alert("Please select a start date.");
      return;
    }
    setSubmitting(true);
    try {
      let paymentId: string | undefined;
      const productId = resolveProductId(product);
      if (!productId) {
        Alert.alert(
          "Product unavailable",
          "This product could not be identified. Please refresh and try again.",
        );
        return;
      }
      const payload: Parameters<typeof api.createSubscription>[0] = {
        quoted_total: loyalty.data?.total,
        ...loyalty.couponPayload,
        items: [
          {
            product_id: productId,
            quantity: qty,
            price: unitPrice,
            amount: unitPrice * qty,
          },
        ],
        pattern,
        custom_days: isCustom && !isMonthly ? weeklyDays : null,
        custom_month_days: isMonthly ? monthDays : null,
        start_date: effStart,
        end_date: effEnd,
        delivery_slot: slot,
        payment_method: paymentMethod,
      };
      if (paymentMethod === "online") {
        const RazorpayCheckout = require("react-native-razorpay").default;
        const order = await api.createSubscriptionRazorpayOrder(payload);
        const checkoutResult = await RazorpayCheckout.open({
          key: order.key_id,
          amount: order.amount,
          currency: order.currency || "INR",
          name: order.name || "Gau Satva",
          description: order.description || "Order payment",
          order_id: order.order_id,
          prefill: {
            name: user?.name || "Gau Satva Customer",
            email: user?.email || "",
            contact: getRazorpayContact(user?.phone),
          },
          method: { upi: true, card: true, netbanking: true, wallet: true },
          theme: { color: Colors.primary },
          retry: { enabled: true, max_count: 1 },
        });
        await api.verifySubscriptionRazorpayPayment({
          razorpay_order_id: checkoutResult.razorpay_order_id,
          razorpay_payment_id: checkoutResult.razorpay_payment_id,
          razorpay_signature: checkoutResult.razorpay_signature,
        });
        paymentId = checkoutResult.razorpay_payment_id;
      } else {
        await api.createSubscription(payload);
      }
      onClose();
      selectCoupon(loyalty.selectionKey);
      onToast(product.name, true);
      await onSuccess(() =>
        api
          .getWallet()
          .then((w) => w.balance ?? 0)
          .catch(() => walletBalance),
      );
      router.push({
        pathname: "/(customer)/order-success",
        params: {
          amount: String(unitPrice * qty),
          items: "1",
          method: paymentMethod,
          type: "subscription",
          ...(paymentId ? { paymentId } : {}),
        },
      } as any);
    } catch (e: any) {
      if (isCutoffError(e)) {
        Alert.alert(
          "Order cut-off time passed",
          e?.message ||
            "Please place this order before the product cut-off time.",
          [{ text: "Got it" }],
        );
        return;
      }
      if (isAddressRequiredError(e)) {
        Alert.alert(
          "Delivery address required",
          "Please add your complete delivery address before choosing payment.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Add Address",
              onPress: () => {
                onClose();
                openAddressRequired(router);
              },
            },
          ],
        );
        return;
      }
      router.push({
        pathname: "/(customer)/order-failed",
        params: {
          amount: String(unitPrice * qty),
          method: paymentMethod,
          reason: e?.message || "Something went wrong",
        },
      } as any);
    } finally {
      setSubmitting(false);
    }
  };

  if (!product) return null;

  const title =
    step === 1
      ? "Subscription Options"
      : step === 3
        ? "Review Subscription"
        : isCustom
          ? "Choose Cadence"
          : "Choose Dates";

  // One fixed footer button for all steps (never hides behind the nav bar)
  const footer =
    step === 1
      ? { label: "Next: Choose Dates →", onPress: goNext, disabled: false }
      : step === 2
        ? {
            label: "Next: Review →",
            onPress: goNext,
            disabled: !isCustom && !startDate,
          }
        : {
            label: submitting
              ? "Placing Order…"
              : `Place Order · ₹${total.toFixed(2)}`,
            onPress: confirm,
            disabled: submitting || (paymentMethod === "wallet" && !canAfford),
          };

  const EstimateBar = () => (
    <View style={smS.estimate}>
      <Ionicons name="bicycle-outline" size={15} color={P.brown} />
      <Text style={smS.estimateTxt}>
        {deliveries} deliver{deliveries === 1 ? "y" : "ies"}
      </Text>
      <View style={smS.estimatePill}>
        <Text style={smS.estimatePillTxt}>
          {!effEnd ? "30 day est." : "in this period"}
        </Text>
      </View>
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaProvider>
        <View style={sheetS.overlay}>
          <View
            style={[
              sheetS.sheet,
              smS.sheet,
              {
                paddingBottom:
                  12 +
                  Math.max(insets.bottom, Platform.OS === "android" ? 35 : 0),
              },
            ]}
          >
            <View style={smS.handle} />

            {/* Header */}
            <View style={smS.headerRow}>
              {step > 1 && (
                <TouchableOpacity
                  style={smS.backBtn}
                  onPress={() => setStep((s) => (s - 1) as 1 | 2)}
                >
                  <Ionicons name="arrow-back" size={14} color={P.text} />
                </TouchableOpacity>
              )}
              <Text style={smS.title}>{title}</Text>
              <StepPills step={step} total={3} />
              <TouchableOpacity style={smS.closeBtn} onPress={onClose}>
                <Ionicons name="close" size={14} color={P.muted} />
              </TouchableOpacity>
            </View>

            {/* Product row (all steps) */}
            <View style={smS.prodRow}>
              {product.image ? (
                <Image source={{ uri: product.image }} style={smS.prodImg} />
              ) : (
                <View style={[smS.prodImg, { backgroundColor: P.amberSoft }]} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={smS.prodName} numberOfLines={1}>
                  {product.name}
                </Text>
                <View style={smS.miniQty}>
                  <Text style={smS.prodUnit}>{formatUnit(product.unit)}</Text>
                  <TouchableOpacity hitSlop={8} onPress={() => changeQty(-1)}>
                    <Ionicons name="remove" size={12} color={P.text} />
                  </TouchableOpacity>
                  <Text style={smS.miniQtyTxt}>Qty {qty}</Text>
                  <TouchableOpacity hitSlop={8} onPress={() => changeQty(1)}>
                    <Ionicons name="add" size={12} color={P.text} />
                  </TouchableOpacity>
                </View>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={smS.prodPrice}>₹{unitPrice}</Text>
                <Text style={smS.prodPer}>per unit</Text>
              </View>
            </View>

            {/* ───────── STEP 1 ───────── */}
            {step === 1 && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ flexShrink: 1 }}
              >
                <View style={smS.card}>
                  <View style={smS.cardHead}>
                    <Text style={smS.cardTitle}>Quantity & Price</Text>
                    <View style={smS.tag}>
                      <Text style={smS.tagTxt}>Per delivery</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <View style={smS.qtyBox}>
                      <Text style={smS.boxLabel}>Quantity</Text>
                      <View style={smS.qtyCtl}>
                        <TouchableOpacity
                          style={smS.qtyBtn}
                          onPress={() => changeQty(-1)}
                        >
                          <Ionicons name="remove" size={14} color={P.text} />
                        </TouchableOpacity>
                        <Text style={smS.qtyBig}>{qty}</Text>
                        <TouchableOpacity
                          style={[smS.qtyBtn, { backgroundColor: P.coral }]}
                          onPress={() => changeQty(1)}
                        >
                          <Ionicons name="add" size={14} color="#fff" />
                        </TouchableOpacity>
                      </View>
                    </View>
                    <View
                      style={[smS.qtyBox, { backgroundColor: P.amberSoft }]}
                    >
                      <Text style={[smS.boxLabel, { textAlign: "right" }]}>
                        Price per delivery
                      </Text>
                      <Text style={smS.priceBig}>₹{total.toFixed(2)}</Text>
                    </View>
                  </View>
                </View>

                {/* Coupon card */}
                <LoyaltyBreakdown
                  quote={loyalty}
                  onBrowse={() => {
                    preserveCouponDraft.current = true;
                    onBrowseCoupons();
                  }}
                />

                {/* Subtotal + Payable (below coupon) */}
                <View style={smS.card}>
                  <View style={smS.billRow}>
                    <Text style={smS.billKey}>Subtotal</Text>
                    <Text style={smS.billVal}>₹{subtotal.toFixed(2)}</Text>
                  </View>
                  {discount > 0 && (
                    <View style={smS.billRow}>
                      <Text style={smS.billKey}>Coupon discount</Text>
                      <Text style={[smS.billVal, { color: T.green }]}>
                        - ₹{discount.toFixed(2)}
                      </Text>
                    </View>
                  )}
                  <View style={smS.divider} />
                  <View style={smS.rowBetween}>
                    <Text style={smS.cardTitle}>Payable</Text>
                    <Text style={smS.totalBig}>₹{total.toFixed(2)}</Text>
                  </View>
                  <Text style={smS.perNote}>per delivery</Text>
                </View>

                <View style={smS.rowBetween}>
                  <Text style={smS.sectionTitle}>Delivery Frequency</Text>
                  <Text style={smS.sectionHint}>Choose cadence</Text>
                </View>
                <View style={smS.optRow}>
                  {subscriptionPatterns.map((p) => {
                    const active = pattern === p.value;
                    return (
                      <TouchableOpacity
                        key={p.value}
                        style={[smS.optCard, active && smS.optCardActive]}
                        onPress={() => setPattern(p.value)}
                        activeOpacity={0.85}
                      >
                        <Text style={smS.optTitle}>{p.label}</Text>
                        <Text style={smS.optHint}>{p.hint}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {isServiceProduct(product) ? (
                  <ServiceSlotPicker value={slot} onChange={setSlot} />
                ) : (
                  <>
                    <View style={smS.rowBetween}>
                      <Text style={smS.sectionTitle}>Delivery Window</Text>
                      <Text style={smS.sectionHint}>Doorstep drop</Text>
                    </View>
                    <View style={smS.optRow}>
                      {DELIVERY_SLOTS.map((s) => {
                        const active = slot === s.value;
                        return (
                          <TouchableOpacity
                            key={s.value}
                            style={[
                              smS.optCard,
                              { alignItems: "center" },
                              active && smS.optCardActive,
                            ]}
                            onPress={() => setSlot(s.value)}
                            activeOpacity={0.85}
                          >
                            <Ionicons
                              name={s.icon as any}
                              size={16}
                              color={active ? P.brown : P.muted}
                            />
                            <Text style={smS.optTitle}>{s.label}</Text>
                            <Text style={smS.optHint}>{s.time}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </>
                )}
              </ScrollView>
            )}

            {/* ───────── STEP 2 · Daily / Alternate → date range ───────── */}
            {step === 2 && !isCustom && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ flexShrink: 1 }}
              >
                <View style={smS.rangeRow}>
                  <View style={smS.rangeBox}>
                    <Text style={smS.rangeLabel}>START</Text>
                    <Text style={smS.rangeVal}>
                      {startDate ? formatDate(startDate) : "—"}
                    </Text>
                  </View>
                  <View style={smS.rangeBox}>
                    <Text style={smS.rangeLabel}>END (OPTIONAL)</Text>
                    <Text style={smS.rangeVal}>
                      {endDate ? formatDate(endDate) : "Ongoing"}
                    </Text>
                  </View>
                </View>

                <View style={smS.calCard}>
                  <MiniCalendar
                    startDate={startDate}
                    endDate={endDate}
                    onSelect={(s, e) => {
                      setStartDate(s);
                      setEndDate(e);
                    }}
                    accentColor={P.coral}
                    rangeColor={P.amber}
                    minDate={tomorrow}
                    isBuyOnce={false}
                  />
                </View>

                <EstimateBar />
              </ScrollView>
            )}

            {/* ───────── STEP 2 · Custom → weekly / monthly ───────── */}
            {step === 2 && isCustom && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ flexShrink: 1 }}
              >
                <View style={smS.optRow}>
                  {CADENCES.map((c) => {
                    const active = customMode === c.value;
                    return (
                      <TouchableOpacity
                        key={c.value}
                        style={[smS.optCard, active && smS.optCardActive]}
                        onPress={() => setCustomMode(c.value)}
                        activeOpacity={0.85}
                      >
                        <View style={smS.rowBetween}>
                          <Ionicons
                            name="calendar-outline"
                            size={13}
                            color={P.brown}
                          />
                          <Text style={smS.optHint}>{c.tag}</Text>
                        </View>
                        <Text style={smS.optTitle}>{c.label}</Text>
                        <Text style={smS.optHint}>{c.hint}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {customMode === "weekly" ? (
                  <View style={smS.card}>
                    <View style={smS.cardHead}>
                      <Text style={smS.cardTitle}>Choose Weekdays</Text>
                      <Text style={smS.sectionHint}>Select one or more</Text>
                    </View>
                    <View style={{ flexDirection: "row", gap: 5 }}>
                      {WEEKDAY_CHOICES.map((d) => {
                        const sel = weeklyDays.includes(d.value);
                        return (
                          <TouchableOpacity
                            key={d.value}
                            style={[smS.dayChip, sel && smS.dayChipActive]}
                            onPress={() => toggleWeekDay(d.value)}
                          >
                            <Text
                              style={[smS.dayChipTxt, sel && { color: "#fff" }]}
                            >
                              {d.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ) : (
                  <View style={smS.calCard}>
                    <MiniCalendar
                      startDate={[...monthDates].sort()[0] ?? tomorrow}
                      endDate={null}
                      multiDates={monthDates}
                      onToggleDate={toggleMonthDate}
                      onSelect={() => {}}
                      accentColor={P.coral}
                      minDate={tomorrow}
                    />
                  </View>
                )}

                <EstimateBar />
              </ScrollView>
            )}

            {/* ───────── STEP 3 · Review ───────── */}
            {step === 3 && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ flexShrink: 1 }}
              >
                <View style={smS.card}>
                  <View style={smS.cardHead}>
                    <Text style={smS.cardTitle}>Bill Total</Text>
                    <View style={smS.tag}>
                      <Text style={smS.tagTxt}>
                        {scheduleLabel} · {slotLabel}
                      </Text>
                    </View>
                  </View>
                  {[
                    ["Quantity/day", `${qty} × ${formatUnit(product.unit)}`],
                    ["Start", formatDate(effStart ?? "")],
                    ["End", effEnd ? formatDate(effEnd) : "Open-ended"],
                    [
                      "Total Deliveries",
                      `~${deliveries}${!effEnd ? " (30-day est.)" : ""}`,
                    ],
                    ["Doorstep delivery", "Free"],
                  ].map(([k, v]) => (
                    <View key={k} style={smS.billRow}>
                      <Text style={smS.billKey}>{k}</Text>
                      <Text style={smS.billVal}>{v}</Text>
                    </View>
                  ))}
                  <View style={smS.divider} />
                  <View style={smS.rowBetween}>
                    <Text style={smS.cardTitle}>Total Payable</Text>
                    <Text style={smS.totalBig}>₹{total.toFixed(2)}</Text>
                  </View>
                  <Text style={smS.perNote}>per delivery</Text>
                </View>

                <PaymentMethodSelector
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  walletBalance={walletBalance}
                  total={total}
                  enabledMethods={paymentMethods}
                />

                {paymentMethod === "wallet" && !canAfford && (
                  <TouchableOpacity
                    style={smS.lowBal}
                    onPress={() => {
                      onClose();
                      router.push("/(customer)/wallet" as any);
                    }}
                  >
                    <Ionicons
                      name="warning-outline"
                      size={13}
                      color={T.orange}
                    />
                    <Text style={smS.lowBalTxt}>
                      Balance is below order amount. Tap to add money.
                    </Text>
                  </TouchableOpacity>
                )}
              </ScrollView>
            )}

            {/* ───────── FIXED FOOTER BUTTON ───────── */}
            <TouchableOpacity
              style={[smS.cta, footer.disabled && { opacity: 0.5 }]}
              onPress={footer.onPress}
              disabled={footer.disabled}
              activeOpacity={0.85}
            >
              <Text style={smS.ctaTxt}>{footer.label}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaProvider>
    </Modal>
  );
}

// ─── 6. STYLES (same as before; dayChip tuned for 7 chips) ──────────────────
const smS = StyleSheet.create({
  sheet: { backgroundColor: P.bg, maxHeight: "94%", paddingTop: 8 },
  handle: {
    width: 36,
    height: 3,
    borderRadius: 2,
    backgroundColor: P.border,
    alignSelf: "center",
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  title: { flex: 1, fontSize: 16, fontWeight: "800", color: P.text },
  backBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: P.card,
    borderWidth: 1,
    borderColor: P.border,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(0,0,0,0.05)",
    alignItems: "center",
    justifyContent: "center",
  },
  prodRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    marginBottom: 12,
    borderRadius: 14,
    backgroundColor: P.card,
    borderWidth: 1,
    borderColor: P.border,
  },
  prodImg: { width: 40, height: 40, borderRadius: 8 },
  prodName: { fontSize: 13, fontWeight: "800", color: P.text },
  prodUnit: { fontSize: 10.5, color: P.muted, fontWeight: "600" },
  miniQty: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  miniQtyTxt: { fontSize: 10.5, fontWeight: "800", color: P.text },
  prodPrice: { fontSize: 15, fontWeight: "900", color: P.brown },
  prodPer: { fontSize: 9.5, color: P.muted },

  card: {
    backgroundColor: P.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    padding: 12,
    marginBottom: 12,
  },
  cardHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  cardTitle: { fontSize: 13, fontWeight: "800", color: P.text },
  tag: {
    backgroundColor: P.amber,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  tagTxt: { fontSize: 9.5, fontWeight: "800", color: P.brown },
  qtyBox: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: P.border,
    padding: 10,
    backgroundColor: "#fff",
  },
  boxLabel: {
    fontSize: 10,
    color: P.muted,
    fontWeight: "600",
    marginBottom: 6,
  },
  qtyCtl: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  qtyBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: P.amberSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyBig: { fontSize: 20, fontWeight: "900", color: P.text },
  priceBig: {
    fontSize: 22,
    fontWeight: "900",
    color: P.brown,
    textAlign: "right",
  },

  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: P.text,
    marginBottom: 8,
    marginTop: 4,
  },
  sectionHint: { fontSize: 10.5, color: P.muted, fontWeight: "600" },
  optRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  optCard: {
    flex: 1,
    padding: 10,
    gap: 3,
    borderRadius: 12,
    backgroundColor: "#fff",
    borderWidth: 1.5,
    borderColor: P.border,
  },
  optCardActive: { backgroundColor: P.amber, borderColor: P.coral },
  optTitle: { fontSize: 12, fontWeight: "800", color: P.text },
  optHint: { fontSize: 9.5, color: P.muted, fontWeight: "600" },

  rangeRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  rangeBox: {
    flex: 1,
    backgroundColor: P.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: P.border,
    padding: 10,
  },
  rangeLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: P.muted,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  rangeVal: { fontSize: 13, fontWeight: "800", color: P.text },
  calCard: {
    backgroundColor: P.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    padding: 12,
    marginBottom: 12,
  },
  dayChip: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 0,
    borderRadius: 10,
    alignItems: "center",
    backgroundColor: P.amberSoft,
    borderWidth: 1,
    borderColor: P.border,
  },
  dayChipActive: { backgroundColor: P.coral, borderColor: P.coral },
  dayChipTxt: { fontSize: 11, fontWeight: "800", color: P.brown },

  estimate: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: P.amber,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 12,
  },
  estimateTxt: { flex: 1, fontSize: 13, fontWeight: "800", color: P.text },
  estimatePill: {
    backgroundColor: "#fff",
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  estimatePillTxt: { fontSize: 10, fontWeight: "800", color: P.text },

  billRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 7,
  },
  billKey: { fontSize: 12, color: P.muted, fontWeight: "500" },
  billVal: { fontSize: 12, color: P.text, fontWeight: "700" },
  divider: { height: 1, backgroundColor: P.border, marginVertical: 8 },
  totalBig: { fontSize: 24, fontWeight: "900", color: P.brown },
  perNote: { fontSize: 10, color: P.muted, textAlign: "right" },
  lowBal: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: T.orangeLight,
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
  },
  lowBalTxt: { flex: 1, fontSize: 11, fontWeight: "700", color: T.orange },

  cta: {
    marginTop: 8,
    marginBottom: 8,
    height: 46,
    borderRadius: 14,
    backgroundColor: P.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaTxt: { fontSize: 14, fontWeight: "800", color: "#fff" },
});

// ─── Shared sheet styles ────────────────────────────────────────────────────
const sheetS = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 34,
    maxHeight: "92%",
  },
  handle: {
    width: 36,
    height: 3,
    backgroundColor: T.border,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 14,
  },
  prodRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: T.radius.md,
    padding: 12,
    marginBottom: 4,
  },
  prodIcon: {
    width: 46,
    height: 46,
    borderRadius: T.radius.sm,
    justifyContent: "center",
    alignItems: "center",
  },
  prodImg: {
    width: 46,
    height: 46,
    borderRadius: T.radius.sm,
    backgroundColor: "#F5F5F3",
  },
  prodName: { fontSize: 14, fontWeight: "800", color: T.text, marginBottom: 3 },
  prodPrice: { fontSize: 12, fontWeight: "600" },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: T.radius.sm,
    backgroundColor: "rgba(0,0,0,0.06)",
    justifyContent: "center",
    alignItems: "center",
  },
  divider: { height: 1, backgroundColor: T.border, marginVertical: 14 },
  sectionLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: T.faint,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 10,
    marginTop: 2,
  },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
    gap: 16,
  },
  qtyBtn: {
    width: 36,
    height: 36,
    borderRadius: T.radius.sm,
    backgroundColor: "#F5F5F3",
    justifyContent: "center",
    alignItems: "center",
  },
  qtyVal: { alignItems: "center", minWidth: 54 },
  qtyNum: { fontSize: 24, fontWeight: "800", color: T.text },
  qtyUnit: { fontSize: 10, fontWeight: "700", marginTop: 1 },
});

// ─── Step Dots ──────────────────────────────────────────────────────────────
function StepDots({
  step,
  total,
  color,
}: {
  step: number;
  total: number;
  color: string;
}) {
  return (
    <View style={dotsS.row}>
      {Array.from({ length: total }).map((_, i) => (
        <React.Fragment key={i}>
          <View
            style={[
              dotsS.dot,
              i < step && { backgroundColor: color },
              i === step - 1 && { width: 18 },
            ]}
          />
          {i < total - 1 && (
            <View
              style={[dotsS.line, i < step - 1 && { backgroundColor: color }]}
            />
          )}
        </React.Fragment>
      ))}
    </View>
  );
}
const dotsS = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginBottom: 18,
    marginTop: 8,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: T.border },
  line: { width: 20, height: 1.5, backgroundColor: T.border, borderRadius: 1 },
});

function PaymentMethodSelector({
  value,
  onChange,
  walletBalance,
  total,
  enabledMethods,
}: {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
  walletBalance: number;
  total: number;
  enabledMethods: PaymentMethodSettings;
}) {
  const allOptions: Array<{
    key: PaymentMethod;
    title: string;
    sub: string;
    icon: keyof typeof Ionicons.glyphMap;
  }> = [
    {
      key: "wallet",
      title: "Wallet",
      sub: `Balance ₹${walletBalance.toFixed(2)}`,
      icon: "wallet-outline",
    },
    {
      key: "online",
      title: "Online",
      sub: "UPI, card, netbanking",
      icon: "card-outline",
    },
    {
      key: "cash_on_delivery",
      title: "Cash on Delivery",
      sub: "Pay at delivery",
      icon: "cash-outline",
    },
  ];
  const options = allOptions.filter((option) => enabledMethods[option.key]);

  return (
    <View style={payS.wrap}>
      <Text style={payS.label}>Payment Method</Text>
      <View style={payS.grid}>
        {options.map((option) => {
          const active = value === option.key;
          const disabled = option.key === "wallet" && walletBalance < total;
          return (
            <TouchableOpacity
              key={option.key}
              style={[
                payS.option,
                active && payS.optionActive,
                disabled && payS.optionDisabled,
              ]}
              onPress={() => !disabled && onChange(option.key)}
              activeOpacity={0.85}
              disabled={disabled}
            >
              <Ionicons
                name={option.icon}
                size={18}
                color={active ? "#fff" : disabled ? T.faint : Colors.primary}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    payS.title,
                    active && payS.titleActive,
                    disabled && payS.disabledText,
                  ]}
                  numberOfLines={1}
                >
                  {option.title}
                </Text>
                <Text
                  style={[
                    payS.sub,
                    active && payS.subActive,
                    disabled && payS.disabledText,
                  ]}
                  numberOfLines={1}
                >
                  {disabled ? "Insufficient balance" : option.sub}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const payS = StyleSheet.create({
  wrap: { marginTop: 14, marginBottom: 5, gap: 10 },
  label: { fontSize: 12, fontWeight: "800", color: T.text },
  grid: { gap: 8 },
  option: {
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: "#fff",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
  },
  optionActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  optionDisabled: {
    backgroundColor: "#F7F7F7",
    opacity: 0.75,
  },
  title: { fontSize: 13, fontWeight: "900", color: T.text },
  titleActive: { color: "#fff" },
  sub: { marginTop: 2, fontSize: 11, fontWeight: "600", color: T.muted },
  subActive: { color: "rgba(255,255,255,0.78)" },
  disabledText: { color: T.faint },
});

// ─── Cart Sheet ─────────────────────────────────────────────────────────────
function CartSheet({
  visible,
  cart,
  walletBalance,
  paymentMethods,
  selectedAddress,
  addresses,
  onSelectAddress,
  onAddAddress,
  onClose,
  onBrowseCoupons,
  onRemove,
  onUpdateQty,
  onPlaceOrder,
  submitting,
}: {
  visible: boolean;
  cart: CartItem[];
  walletBalance: number;
  paymentMethods: PaymentMethodSettings;
  selectedAddress: any;
  addresses: any[];
  onSelectAddress: (address: any) => void;
  onAddAddress: () => void;
  onClose: () => void;
  onBrowseCoupons: () => void;
  onRemove: (id: string) => void;
  onUpdateQty: (id: string, q: number) => void;
  onPlaceOrder: (paymentMethod: PaymentMethod, serviceSlot?: string) => void;
  submitting: boolean;
}) {
  const router = useRouter();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("wallet");
  const [addressPickerVisible, setAddressPickerVisible] = useState(false);
  const [serviceSlot, setServiceSlot] = useState("06:00-07:00");
  const slide = useRef(new Animated.Value(SCREEN_WIDTH)).current;
  const overlay = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setPaymentMethod((current) =>
        paymentMethods[current]
          ? current
          : getFirstEnabledPaymentMethod(paymentMethods),
      );
      Animated.parallel([
        Animated.spring(slide, {
          toValue: 0,
          useNativeDriver: true,
          damping: 20,
          stiffness: 220,
        }),
        Animated.timing(overlay, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slide, {
          toValue: SCREEN_WIDTH,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(overlay, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, paymentMethods]);

  const unavailableItems = cart.filter((i) => isUnavailable(i.product));
  const hasUnavailable = unavailableItems.length > 0;
  const loyalty = useLoyaltyQuote(quoteItems(cart), visible);
  const cartTotal = loyalty.data?.total ?? getPayableTotal(cart);
  const canAfford = walletBalance >= cartTotal;
  if (!visible) return null;

  const handleConfirmOrderPress = () => {
    if (!loyalty.ready) {
      Alert.alert(
        "Check total",
        loyalty.error || "Please wait while the payable amount is calculated.",
      );
      return;
    }
    console.log("[Cart] confirm place order", {
      paymentMethod,
      itemCount: cart.length,
      cartTotal,
      walletBalance,
    });
    onPlaceOrder(
      paymentMethod,
      cart.some((item) => isServiceProduct(item.product))
        ? serviceSlot
        : undefined,
    );
  };

  const requestPlaceOrder = () => {
    if (hasUnavailable) return;
    console.log("[Cart] place order tapped", {
      paymentMethod,
      itemCount: cart.length,
      cartTotal,
      walletBalance,
    });
    Alert.alert(
      "Place this order",
      `Total ₹${cartTotal.toFixed(2)} for ${cart.length} item${cart.length > 1 ? "s" : ""}.`,
      [
        {
          text: "Add More",
          style: "cancel",
          onPress: () => {
            onClose();
            router.push("/(customer)/catalog" as any);
          },
        },
        {
          text: "Place Order",
          onPress: handleConfirmOrderPress,
        },
      ],
    );
  };

  return (
    <>
      <Modal visible={visible} transparent animationType="none">
        <View style={{ flex: 1 }}>
          <Animated.View style={[cartS.overlay, { opacity: overlay }]}>
            <TouchableOpacity
              style={{ flex: 1 }}
              onPress={onClose}
              activeOpacity={1}
            />
          </Animated.View>
          <Animated.View
            style={[cartS.sidebar, { transform: [{ translateX: slide }] }]}
          >
            <View style={cartS.header}>
              <TouchableOpacity onPress={onClose} style={cartS.backBtn}>
                <Ionicons name="arrow-back" size={16} color={T.muted} />
              </TouchableOpacity>
              <Text style={cartS.title}>Cart</Text>
              {cart.length > 0 && (
                <View style={cartS.badge}>
                  <Text style={cartS.badgeTxt}>{cart.length}</Text>
                </View>
              )}
            </View>

            <ScrollView
              style={cartS.contentScroll}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={cartS.contentScrollInner}
            >
              <TouchableOpacity
                style={cartS.addressCard}
                activeOpacity={0.86}
                onPress={() => {
                  if (addresses.length > 0) {
                    setAddressPickerVisible(true);
                  } else {
                    onAddAddress();
                  }
                }}
              >
                <Ionicons
                  name="location-outline"
                  size={14}
                  color={Colors.primary}
                />
                {selectedAddress ? (
                  <>
                    <Text style={cartS.addressTypeText} numberOfLines={1}>
                      {String(selectedAddress.label || "home").toUpperCase()}
                    </Text>
                    <Text style={cartS.addressText} numberOfLines={1}>
                      {formatDeliveryAddress(selectedAddress)}
                    </Text>
                  </>
                ) : (
                  <Text style={cartS.addressMissing} numberOfLines={1}>
                    Add delivery address
                  </Text>
                )}
                <Text style={cartS.changeAddressText}>
                  {selectedAddress ? "Change" : "Add"}
                </Text>
              </TouchableOpacity>

              {cart.some((item) => isServiceProduct(item.product)) && (
                <ServiceSlotPicker
                  value={serviceSlot}
                  onChange={setServiceSlot}
                />
              )}
              <View style={cartS.walletStrip}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Ionicons
                    name="wallet-outline"
                    size={12}
                    color={canAfford ? T.green : T.orange}
                  />
                  <Text style={cartS.walletLabel}>Wallet</Text>
                </View>
                <Text
                  style={[
                    cartS.walletBal,
                    { color: canAfford ? T.green : T.orange },
                  ]}
                >
                  ₹{walletBalance.toFixed(2)}
                </Text>
              </View>

              <View style={cartS.divider} />

              {cart.length === 0 ? (
                <View style={cartS.empty}>
                  <Ionicons name="cart-outline" size={36} color={T.faint} />
                  <Text style={cartS.emptyTxt}>Cart is empty</Text>
                </View>
              ) : (
                <View>
                  {cart.map((item) => {
                    const theme = getCategoryTheme(item.product.category);
                    const out = isUnavailable(item.product);
                    return (
                      <View
                        key={item.id}
                        style={[cartS.item, out && { opacity: 0.55 }]}
                      >
                        <View
                          style={[cartS.icon, { backgroundColor: theme.bg }]}
                        >
                          <Ionicons
                            name={theme.icon as any}
                            size={14}
                            color={theme.accent}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={cartS.itemName} numberOfLines={2}>
                            {item.product.name}
                          </Text>
                          {out ? (
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: "800",
                                color: T.red,
                              }}
                            >
                              item Out of stock · Stock updates when available
                            </Text>
                          ) : (
                            <Text style={cartS.itemPrice}>
                              ₹{(item.product.price * item.quantity).toFixed(2)}
                            </Text>
                          )}
                        </View>
                        <View style={cartS.qtyRow}>
                          <TouchableOpacity
                            style={cartS.qtyBtn}
                            onPress={() =>
                              item.quantity > 1
                                ? onUpdateQty(item.id, item.quantity - 1)
                                : onRemove(item.id)
                            }
                          >
                            <Ionicons
                              name={
                                item.quantity === 1 ? "trash-outline" : "remove"
                              }
                              size={11}
                              color={item.quantity === 1 ? T.red : T.text}
                            />
                          </TouchableOpacity>
                          <Text style={cartS.qtyVal}>{item.quantity}</Text>
                          <TouchableOpacity
                            style={[
                              cartS.qtyBtn,
                              { backgroundColor: theme.accent },
                            ]}
                            onPress={() => {
                              if (out) return;
                              const m = item.product.stock ?? 0;
                              if (item.quantity >= m) {
                                alert(`Only ${m} available`);
                                return;
                              }
                              onUpdateQty(item.id, item.quantity + 1);
                            }}
                          >
                            <Ionicons name="add" size={11} color="#fff" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>

            {cart.length > 0 && (
              <View style={cartS.footer}>
                <LoyaltyBreakdown quote={loyalty} onBrowse={onBrowseCoupons} />
                <View style={cartS.divider} />
                <View style={cartS.totalRow}>
                  <Text style={cartS.totalLabel}>Total</Text>
                  <Text
                    style={[
                      cartS.totalVal,
                      { color: canAfford ? T.text : T.orange },
                    ]}
                  >
                    ₹{cartTotal.toFixed(2)}
                  </Text>
                </View>
                {hasUnavailable && (
                  <View style={cartS.lowBal}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={12}
                      color={T.red}
                    />
                    <Text style={[cartS.lowBalTxt, { color: T.red }]}>
                      {unavailableItems.length} item unavailable hai. Remove it
                      or wait for the stock to be available.
                    </Text>
                  </View>
                )}
                <PaymentMethodSelector
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  walletBalance={walletBalance}
                  total={cartTotal}
                  enabledMethods={paymentMethods}
                />
                {paymentMethod === "wallet" && !canAfford && (
                  <View style={cartS.lowBal}>
                    <Ionicons
                      name="warning-outline"
                      size={11}
                      color={T.orange}
                    />
                    <Text style={cartS.lowBalTxt}>
                      Insufficient balance. Recharge to order.
                    </Text>
                    <TouchableOpacity
                      style={cartS.addMoneyBtn}
                      onPress={() => {
                        onClose();
                        router.push("/(customer)/wallet" as any);
                      }}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name="add-circle-outline"
                        size={13}
                        color="#fff"
                      />
                      <Text style={cartS.addMoneyTxt}>Add Money</Text>
                    </TouchableOpacity>
                  </View>
                )}
                <Button
                  title={
                    hasUnavailable
                      ? "RemoveUnavailable items"
                      : submitting
                        ? "Placing Order…"
                        : `Place Order · ₹${cartTotal.toFixed(2)}`
                  }
                  onPress={requestPlaceOrder}
                  loading={submitting}
                  disabled={submitting || hasUnavailable}
                />
              </View>
            )}
          </Animated.View>
          {addressPickerVisible && (
            <View style={cartS.pickerOverlay}>
              <View style={cartS.pickerSheet}>
                <View style={cartS.pickerHeader}>
                  <Text style={cartS.pickerTitle}>Choose Delivery Address</Text>
                  <TouchableOpacity
                    style={cartS.pickerClose}
                    onPress={() => setAddressPickerVisible(false)}
                  >
                    <Ionicons name="close" size={16} color={T.muted} />
                  </TouchableOpacity>
                </View>
                <ScrollView showsVerticalScrollIndicator={false}>
                  {addresses.map((address) => {
                    const active = selectedAddress?.id === address.id;
                    return (
                      <TouchableOpacity
                        key={address.id || formatDeliveryAddress(address)}
                        style={[
                          cartS.pickerAddress,
                          active && cartS.pickerAddressActive,
                        ]}
                        onPress={() => {
                          onSelectAddress(address);
                          setAddressPickerVisible(false);
                        }}
                      >
                        <View style={cartS.pickerAddressTop}>
                          <Text style={cartS.pickerAddressLabel}>
                            {String(address.label || "home").toUpperCase()}
                          </Text>
                          {active && (
                            <Ionicons
                              name="checkmark-circle"
                              size={18}
                              color={Colors.primary}
                            />
                          )}
                        </View>
                        <Text style={cartS.pickerAddressText}>
                          {formatDeliveryAddress(address)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    style={cartS.newAddressBtn}
                    onPress={() => {
                      setAddressPickerVisible(false);
                      onAddAddress();
                    }}
                  >
                    <Ionicons
                      name="add-circle-outline"
                      size={18}
                      color="#fff"
                    />
                    <Text style={cartS.newAddressText}>New Address</Text>
                  </TouchableOpacity>
                </ScrollView>
              </View>
            </View>
          )}
        </View>
      </Modal>
    </>
  );
}
const cartS = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  sidebar: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    width: SCREEN_WIDTH * 0.82,
    backgroundColor: T.surface,
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
    paddingBottom: 34,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 18,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 14,
    gap: 10,
  },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: T.radius.sm,
    backgroundColor: "#F5F5F3",
    justifyContent: "center",
    alignItems: "center",
  },
  title: { fontSize: 17, fontWeight: "800", color: T.text, flex: 1 },
  badge: {
    backgroundColor: Colors.primary,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  badgeTxt: { fontSize: 10, fontWeight: "800", color: "#fff" },
  contentScroll: { flex: 1 },
  contentScrollInner: { paddingBottom: 6 },
  addressCard: {
    minHeight: 38,
    marginHorizontal: 16,
    marginBottom: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.primary + "22",
    backgroundColor: "#F8FBF7",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  changeAddressText: {
    fontSize: 10.5,
    fontWeight: "900",
    color: Colors.primary,
  },
  addressTypeText: { fontSize: 9.5, fontWeight: "900", color: Colors.primary },
  addressText: { flex: 1, fontSize: 11.5, fontWeight: "700", color: T.text },
  addressMissing: { flex: 1, fontSize: 11.5, fontWeight: "800", color: T.red },
  walletStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F7F6F4",
    borderRadius: T.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginHorizontal: 16,
    marginBottom: 4,
  },
  walletLabel: { fontSize: 12, fontWeight: "600", color: T.muted },
  walletBal: { fontSize: 14, fontWeight: "800" },
  divider: { height: 1, backgroundColor: T.border, marginVertical: 8 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: T.radius.sm,
    justifyContent: "center",
    alignItems: "center",
  },
  itemName: { fontSize: 12, fontWeight: "700", color: T.text, marginBottom: 3 },
  itemPrice: { fontSize: 11, fontWeight: "700", color: T.muted },
  qtyRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  qtyBtn: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: "#F5F5F3",
    justifyContent: "center",
    alignItems: "center",
  },
  qtyVal: {
    fontSize: 13,
    fontWeight: "800",
    color: T.text,
    minWidth: 16,
    textAlign: "center",
  },
  footer: { paddingHorizontal: 16 },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  totalLabel: { fontSize: 13, fontWeight: "700", color: T.muted },
  totalVal: { fontSize: 19, fontWeight: "800" },
  lowBal: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: T.orangeLight,
    borderRadius: T.radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  lowBalTxt: { fontSize: 11, fontWeight: "600", color: T.orange, flex: 1 },
  addMoneyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: T.orange,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  addMoneyTxt: { color: "#fff", fontSize: 10, fontWeight: "800" },
  empty: {
    alignItems: "center",
    paddingVertical: 60,
    gap: 8,
    flex: 1,
    justifyContent: "center",
  },
  emptyTxt: { fontSize: 14, fontWeight: "600", color: T.faint },
  pickerOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.28)",
    justifyContent: "flex-end",
  },
  pickerSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
    maxHeight: "58%",
  },
  pickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  pickerTitle: { fontSize: 16, fontWeight: "900", color: T.text },
  pickerClose: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#F5F5F3",
    alignItems: "center",
    justifyContent: "center",
  },
  pickerAddress: {
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 9,
    backgroundColor: "#fff",
  },
  pickerAddressActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + "08",
  },
  pickerAddressTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  pickerAddressLabel: {
    fontSize: 11,
    fontWeight: "900",
    color: Colors.primary,
  },
  pickerAddressText: {
    fontSize: 12,
    fontWeight: "700",
    color: T.text,
    lineHeight: 17,
  },
  newAddressBtn: {
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
    marginBottom: 8,
  },
  newAddressText: { fontSize: 13, fontWeight: "900", color: "#fff" },
});

// ─── Mini Cart Pill ──────────────────────────────────────────────────────────
function MiniCartPill({
  cart,
  onPress,
}: {
  cart: CartItem[];
  onPress: () => void;
}) {
  const ty = useRef(new Animated.Value(80)).current;
  const sc = useRef(new Animated.Value(0.9)).current;
  const bounce = useRef(new Animated.Value(1)).current;
  const prev = useRef(0);
  const total = cart.reduce((s, c) => s + c.quantity, 0);
  const sum = getPayableTotal(cart);

  useEffect(() => {
    if (total > 0) {
      Animated.parallel([
        Animated.spring(ty, {
          toValue: 0,
          useNativeDriver: true,
          damping: 18,
          stiffness: 220,
        }),
        Animated.spring(sc, {
          toValue: 1,
          useNativeDriver: true,
          damping: 14,
          stiffness: 200,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.spring(ty, {
          toValue: 80,
          useNativeDriver: true,
          damping: 18,
          stiffness: 220,
        }),
        Animated.spring(sc, {
          toValue: 0.9,
          useNativeDriver: true,
          damping: 14,
          stiffness: 200,
        }),
      ]).start();
    }
    if (total > 0 && total !== prev.current) {
      Animated.sequence([
        Animated.spring(bounce, {
          toValue: 1.1,
          useNativeDriver: true,
          damping: 6,
          stiffness: 400,
        }),
        Animated.spring(bounce, {
          toValue: 1,
          useNativeDriver: true,
          damping: 10,
          stiffness: 300,
        }),
      ]).start();
    }
    prev.current = total;
  }, [total]);

  if (total === 0) return null;

  return (
    <Animated.View
      style={[pillS.wrap, { transform: [{ translateY: ty }, { scale: sc }] }]}
    >
      <TouchableOpacity
        style={pillS.pill}
        onPress={onPress}
        activeOpacity={0.9}
      >
        <Animated.View
          style={[pillS.badge, { transform: [{ scale: bounce }] }]}
        >
          <Text style={pillS.badgeTxt}>{total}</Text>
        </Animated.View>
        <View style={{ flex: 1 }}>
          <Text style={pillS.label}>View Cart</Text>
          <Text style={pillS.sub}>
            {cart.length} item{cart.length > 1 ? "s" : ""}
          </Text>
        </View>
        <Text style={pillS.total}>₹{sum.toFixed(0)}</Text>
        <View style={pillS.arrow}>
          <Ionicons name="chevron-forward" size={12} color={Colors.primary} />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}
const pillS = StyleSheet.create({
  wrap: {
    position: "absolute",
    bottom: 20,
    left: 16,
    right: 16,
    zIndex: 100,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 12,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: T.text,
    borderRadius: 18,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 12,
    gap: 10,
  },
  badge: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    minWidth: 30,
    height: 30,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 6,
  },
  badgeTxt: { fontSize: 13, fontWeight: "900", color: "#fff" },
  label: { fontSize: 13, fontWeight: "800", color: "#fff" },
  sub: { fontSize: 10, color: "rgba(255,255,255,0.5)", marginTop: 1 },
  total: { fontSize: 14, fontWeight: "800", color: "#fff" },
  arrow: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: Colors.primary + "28",
    justifyContent: "center",
    alignItems: "center",
  },
});

// ─── Banner / New Arrival Details Modal (scrollable, bottom sheet)
function BannerDetailsModal({
  slide,
  visible,
  onClose,
}: {
  slide: CatalogSlide | null;
  visible: boolean;
  onClose: () => void;
}) {
  const slideAnim = useRef(new Animated.Value(400)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 65,
          friction: 11,
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 400,
          duration: 220,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  if (!slide) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View
          style={[bannerModalS.backdrop, { opacity: backdropAnim }]}
        />
      </TouchableWithoutFeedback>

      <Animated.View
        style={[bannerModalS.sheet, { transform: [{ translateY: slideAnim }] }]}
      >
        <View style={bannerModalS.handle} />

        <TouchableOpacity
          style={bannerModalS.closeBtn}
          onPress={onClose}
          activeOpacity={0.8}
        >
          <Ionicons name="close" size={20} color="#555" />
        </TouchableOpacity>

        <ScrollView
          style={bannerModalS.contentScroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 32, paddingTop: 8 }}
        >
          <LinearGradient
            colors={
              (slide.colors as [string, string]) ?? ["#123524", "#1f6f43"]
            }
            style={bannerModalS.imageBox}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Image
              source={slide.image}
              style={bannerModalS.image}
              resizeMode="contain"
            />
          </LinearGradient>

          <Text style={bannerModalS.kicker}>{slide.kicker}</Text>
          <Text style={bannerModalS.title}>{slide.title}</Text>

          <View style={bannerModalS.descBox}>
            <Text style={bannerModalS.descLabel}>Details</Text>
            <Text style={bannerModalS.descText}>{slide.subtitle}</Text>
          </View>
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const bannerModalS = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: "88%",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
    elevation: 20,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E5E7EB",
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 4,
  },
  closeBtn: {
    position: "absolute",
    top: 16,
    right: 18,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  contentScroll: {
    paddingHorizontal: 20,
    marginTop: 16,
  },
  imageBox: {
    height: 180,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
    overflow: "hidden",
  },
  image: { width: "70%", height: "80%" },
  kicker: {
    fontSize: 10,
    fontWeight: "900",
    color: T.amber,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  title: {
    fontSize: 20,
    fontWeight: "900",
    color: T.text,
    letterSpacing: -0.5,
    marginBottom: 14,
  },
  descBox: {
    backgroundColor: "#F7F6F4",
    borderRadius: 14,
    padding: 14,
  },
  descLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: T.faint,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  descText: {
    fontSize: 13.5,
    color: T.muted,
    lineHeight: 20,
    fontWeight: "500",
  },
});

// ─── Already-subscribed popup
function ExistingSubscriptionModal({
  visible,
  product,
  subscriptionOnly,
  onClose,
  onEditQty,
  onOrderToday,
  onNewSlot,
}: {
  visible: boolean;
  product: any;
  subscriptionOnly: boolean;
  onClose: () => void;
  onEditQty: () => void;
  onOrderToday: () => void;
  onNewSlot: () => void;
}) {
  if (!product) return null;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={mBase.overlay}>
        <AnimCard visible={visible}>
          <View
            style={[
              mBase.iconRing,
              { borderColor: T.amberBorder, backgroundColor: T.amberLight },
            ]}
          >
            <Ionicons name="repeat" size={22} color={T.amber} />
          </View>
          <Text style={mBase.title}>Already subscribed</Text>
          <Text style={mBase.sub}>
            You already have an active subscription for{" "}
            <Text style={{ fontWeight: "800", color: T.text }}>
              {product.name}
            </Text>
            . What would you like to do?
          </Text>

          {subscriptionOnly && (
            <View style={existS.note}>
              <Ionicons
                name="information-circle-outline"
                size={14}
                color={T.red}
              />
              <Text style={existS.noteTxt}>
                This product is subscription-only, so it can't be added to cart.
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={[mBase.btn, { backgroundColor: T.amber, marginBottom: 8 }]}
            onPress={onEditQty}
          >
            <Text style={mBase.btnTxt}>Change quantity</Text>
          </TouchableOpacity>

          {!subscriptionOnly && (
            <TouchableOpacity
              style={[mBase.btn, { backgroundColor: T.green, marginBottom: 8 }]}
              onPress={onOrderToday}
            >
              <Text style={mBase.btnTxt}>Order for today only</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[mBase.btn, existS.outlineBtn]}
            onPress={onNewSlot}
          >
            <Text style={[mBase.btnTxt, { color: T.text }]}>
              Subscribe for a different slot
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={mBase.cancelBtn} onPress={onClose}>
            <Text style={mBase.cancelBtnTxt}>Cancel</Text>
          </TouchableOpacity>
        </AnimCard>
      </View>
    </Modal>
  );
}

function EditSubscriptionQtyModal({
  visible,
  product,
  currentQty,
  submitting,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  product: any;
  currentQty: number;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (qty: number, scope: "today" | "all") => void;
}) {
  const [qty, setQty] = useState(currentQty || 1);
  const [scope, setScope] = useState<"today" | "all">("all");
  const theme = getCategoryTheme(product?.category);

  useEffect(() => {
    if (visible) {
      setQty(currentQty || 1);
      setScope("all");
    }
  }, [visible, currentQty]);

  if (!product) return null;
  const total = (product.price ?? 0) * qty;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={sheetS.overlay}>
        <View style={sheetS.sheet}>
          <View style={sheetS.handle} />
          <View style={[sheetS.prodRow, { backgroundColor: theme.bg }]}>
            <View style={{ flex: 1 }}>
              <Text style={sheetS.prodName}>{product.name}</Text>
              <Text style={[sheetS.prodPrice, { color: theme.accent }]}>
                ₹{product.price} · {formatUnit(product.unit)}
              </Text>
            </View>
            <TouchableOpacity style={sheetS.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={14} color={T.muted} />
            </TouchableOpacity>
          </View>

          <Text style={[sheetS.sectionLabel, { marginTop: 14 }]}>
            Apply change to
          </Text>
          <View style={existS.scopeRow}>
            {(
              [
                { v: "today", label: "Today only" },
                { v: "all", label: "Till end of subscription" },
              ] as const
            ).map((o) => {
              const active = scope === o.v;
              return (
                <TouchableOpacity
                  key={o.v}
                  style={[
                    existS.scopeBtn,
                    active && {
                      backgroundColor: T.amber,
                      borderColor: T.amber,
                    },
                  ]}
                  onPress={() => setScope(o.v)}
                >
                  <Text style={[existS.scopeTxt, active && { color: "#fff" }]}>
                    {o.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={sheetS.sectionLabel}>Quantity</Text>
          <View style={sheetS.qtyRow}>
            <TouchableOpacity
              style={sheetS.qtyBtn}
              onPress={() => setQty((q) => Math.max(1, q - 1))}
            >
              <Ionicons name="remove" size={15} color={T.text} />
            </TouchableOpacity>
            <View style={sheetS.qtyVal}>
              <Text style={sheetS.qtyNum}>{qty}</Text>
              <Text style={[sheetS.qtyUnit, { color: theme.accent }]}>
                {formatUnit(product.unit)}
              </Text>
            </View>
            <TouchableOpacity
              style={[sheetS.qtyBtn, { backgroundColor: theme.accent }]}
              onPress={() => {
                const m = productStock(product, Infinity);
                if (qty >= m) {
                  alert(`Only ${m} available`);
                  return;
                }
                setQty((q) => q + 1);
              }}
            >
              <Ionicons name="add" size={15} color="#fff" />
            </TouchableOpacity>
          </View>

          <Text style={existS.perDelivery}>
            {scope === "today" ? "Today's delivery" : "Per delivery"}: ₹
            {total.toFixed(2)}
          </Text>
          <View style={{ height: 14 }} />
          <Button
            title={submitting ? "Updating…" : "Update quantity"}
            onPress={() => onConfirm(qty, scope)}
            loading={submitting}
            disabled={submitting || qty === currentQty}
          />
          <View style={{ height: 16 }} />
        </View>
      </View>
    </Modal>
  );
}

const existS = StyleSheet.create({
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: T.redLight,
    borderRadius: T.radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginBottom: 14,
    width: "100%",
  },
  noteTxt: { flex: 1, fontSize: 11.5, fontWeight: "700", color: T.red },
  outlineBtn: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
    borderColor: T.border,
  },
  perDelivery: { fontSize: 12, fontWeight: "700", color: T.muted },
  scopeRow: { flexDirection: "row", gap: 8, marginBottom: 16 },
  scopeBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: T.radius.md,
    borderWidth: 1.5,
    borderColor: T.border,
    backgroundColor: "#F7F6F4",
    alignItems: "center",
  },
  scopeTxt: { fontSize: 12, fontWeight: "700", color: T.text },
});

// ─── Main Screen
export default function CatalogScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  //--floaring header--
  const headerAnim = useRef(new Animated.Value(1)).current; // 1 = visible, 0 = hidden
  const headerVisibleRef = useRef(true);
  const lastScrollY = useRef(0);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [headerSolid, setHeaderSolid] = useState(false);

  const setHeaderVisible = useCallback(
    (visible: boolean) => {
      if (headerVisibleRef.current === visible) return;
      headerVisibleRef.current = visible;
      Animated.timing(headerAnim, {
        toValue: visible ? 1 : 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    },
    [headerAnim],
  );

  const onListScroll = useCallback(
    (e: any) => {
      const y = e.nativeEvent.contentOffset.y;
      const dy = y - lastScrollY.current;
      lastScrollY.current = y;

      const pastBanner = y > BANNER_H - 60;
      setHeaderSolid((prev) => (prev === pastBanner ? prev : pastBanner));

      if (pastBanner || y <= 10 || dy < -4)
        setHeaderVisible(true); // keep icons visible once the strip is showing
      else if (dy > 4) setHeaderVisible(false);

      // user stopped scrolling -> bring icons back
      if (idleTimer.current) clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => setHeaderVisible(true), 700);
    },
    [setHeaderVisible],
  );

  useEffect(
    () => () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
    },
    [],
  );
  //-------------------
  const { user, updateUser } = useAuth();
  const [linkedAdminId, setLinkedAdminId] = useState<string | null>(
    (user as any)?.admin_id ?? (user as any)?.referral_admin_id ?? null,
  );
  const catalogOrder = useCatalogOrder(linkedAdminId);
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [discoveryView, setDiscoveryView] = useState<string | null>(null);
  const [popularIds, setPopularIds] = useState<string[]>([]);
  const [recentBoughtIds, setRecentBoughtIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [quickAddVisible, setQuickAddVisible] = useState(false);
  const [quickAddProduct, setQuickAddProduct] = useState<any>(null);
  const [quickAddSubmitting, setQuickAddSubmitting] = useState(false);

  const [subscribeVisible, setSubscribeVisible] = useState(false);
  const [subscribeProduct, setSubscribeProduct] = useState<any>(null);
  const [subscribeQty, setSubscribeQty] = useState(1);
  const [existingSubVisible, setExistingSubVisible] = useState(false);
  const [existingSubProduct, setExistingSubProduct] = useState<any>(null);
  const [existingSub, setExistingSub] = useState<any>(null);
  const [editQtyVisible, setEditQtyVisible] = useState(false);
  const [editQtySubmitting, setEditQtySubmitting] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartVisible, setCartVisible] = useState(false);
  const couponReturnTarget = useRef<"cart" | "subscription" | null>(null);
  useFocusEffect(
    useCallback(() => {
      const target = couponReturnTarget.current;
      if (!target) return;
      const frame = requestAnimationFrame(() => {
        couponReturnTarget.current = null;
        if (target === "cart") setCartVisible(true);
        else setSubscribeVisible(true);
      });
      return () => cancelAnimationFrame(frame);
    }, []),
  );
  const [submitting, setSubmitting] = useState(false);

  const cartHydratedRef = useRef(false);
  const cutoffsLoadedRef = useRef(false);
  const lastSavedRef = useRef("");
  const userId = (user as any)?.id ?? (user as any)?._id;
  const userIdRef = useRef(userId);
  const [toastMessage, setToastMessage] = useState<string | undefined>(
    undefined,
  );

  const cartSignature = (items: CartItem[]) =>
    JSON.stringify(
      items
        .map((i) => [String(resolveProductId(i.product)), i.quantity])
        .sort(),
    );

  useEffect(() => {
    userIdRef.current = userId;
    cartHydratedRef.current = false;
    lastSavedRef.current = "";
    setCart([]);
  }, [userId]);

  const [subSheetVisible, setSubSheetVisible] = useState(false);
  const [activeSubscriptions, setActiveSubscriptions] = useState<any[]>([]);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const [successVisible, setSuccessVisible] = useState(false);
  const [successIsSub, setSuccessIsSub] = useState(false);
  const [successItemCount, setSuccessItemCount] = useState(1);
  const [walletErrorVisible, setWalletErrorVisible] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodSettings>(
    DEFAULT_PAYMENT_METHODS,
  );
  const [orderCutoffs, setOrderCutoffs] = useState<OrderCutoffRule[]>([]);
  const [deliveryWindows, setDeliveryWindows] = useState<DeliveryWindowRule[]>(
    [],
  );
  const [ratings, setRatings] = useState<
    Record<string, { average: number; total: number }>
  >({});
  const [toastVisible, setToastVisible] = useState(false);
  const [toastProduct, setToastProduct] = useState("");
  const [toastIsSub, setToastIsSub] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [wishToastVisible, setWishToastVisible] = useState(false);
  const [wishToastKey, setWishToastKey] = useState(0);
  const [wishToastName, setWishToastName] = useState("");
  const [wishToastTitle, setWishToastTitle] = useState("Added to favourites");
  const [activeNewSlide, setActiveNewSlide] = useState(0);
  const [catalogSlides, setCatalogSlides] = useState<CatalogSlide[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    null,
  );
  const [selectedBannerSlide, setSelectedBannerSlide] =
    useState<CatalogSlide | null>(null);
  const [bannerModalVisible, setBannerModalVisible] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const newSlidesScrollRef = useRef<ScrollView>(null);
  const activeNewSlideRef = useRef(0);
  const isFocused = useIsFocused();
  const {
    addToCartProduct,
    addToCartQty,
    category: routeCategory,
    collection,
  } = useLocalSearchParams<{
    addToCartProduct?: string;
    addToCartQty?: string;
    category?: string;
    collection?: string;
  }>();
  useEffect(() => {
    if (
      collection === "__popular" ||
      collection === "__recent" ||
      collection === "__new"
    ) {
      setSelectedCategory(null);
      setDiscoveryView(collection);
    } else if (typeof routeCategory === "string") {
      setSelectedCategory(routeCategory || null);
      setDiscoveryView(null);
    }
  }, [routeCategory, collection]);

  const tomorrow = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return dateToString(d);
  }, []);

  const addressBook = useMemo(() => {
    const saved = Array.isArray((user as any)?.addresses)
      ? [...((user as any).addresses || [])]
      : [];
    if (!saved.length && user?.address) {
      saved.push({
        id: (user.address as any).id || "addr_default",
        label: (user.address as any).label || "home",
        is_default: true,
        ...(user.address as any),
      });
    }
    return saved.filter((address) => hasCompleteDeliveryAddress(address));
  }, [user]);

  const selectedAddress = useMemo(() => {
    if (!addressBook.length) return user?.address || null;
    return (
      addressBook.find((address) => address.id === selectedAddressId) ||
      addressBook.find((address) => address.is_default) ||
      addressBook[0]
    );
  }, [addressBook, selectedAddressId, user?.address]);

  useEffect(() => {
    if (!selectedAddressId && selectedAddress?.id) {
      setSelectedAddressId(selectedAddress.id);
    }
  }, [selectedAddress?.id, selectedAddressId]);

  const handleSelectDeliveryAddress = async (address: any) => {
    const nextBook = addressBook.map((item) => ({
      ...item,
      is_default: item.id === address.id,
    }));
    try {
      await api.updateProfile({
        address: { ...address, is_default: true },
        addresses: nextBook,
      });
      setSelectedAddressId(address.id);
      updateUser({
        address: { ...address, is_default: true },
        addresses: nextBook,
      } as any);
      return true;
    } catch {
      Alert.alert(
        "Address update failed",
        "Could not save this delivery address. Please check your connection and try again.",
      );
      return false;
    }
  };

  const fetchSubs = useCallback(async () => {
    try {
      const subs = await api.getSubscriptions();
      setActiveSubscriptions(
        (subs || []).filter((s: any) => s.status === "active" || !s.status),
      );
    } catch {}
  }, []);

  useEffect(() => {
    if (!isFocused || !userId) return;
    api
      .getWishlistIds()
      .then((ids) => setWishlistIds(new Set((ids || []).map(String))))
      .catch(() => {});
  }, [isFocused, userId]);

  const fetchPaymentMethods = useCallback(async () => {
    try {
      const appSettings = await api.getCustomerAppSettings();
      setPaymentMethods(normalizePaymentMethods(appSettings));
    } catch {
      // Keep the last known settings so checkout does not jump on flaky network.
    }
  }, []);

  const fetchDeliveryWindows = useCallback(async () => {
    try {
      const windows = await fetchDeliveryWindowsForProducts(
        products,
        linkedAdminId,
      );
      setDeliveryWindows(windows || []);
    } catch {
      // Keep the current promise while the network settles.
    }
  }, [products, linkedAdminId]);

  const ratedIdsRef = useRef<Set<string>>(new Set());

  const fetchRatings = useCallback(async (list: any[]) => {
    const fresh = (list || []).filter((p) => {
      const id = resolveProductId(p);
      return id && !ratedIdsRef.current.has(String(id));
    });
    if (!fresh.length) return;
    fresh.forEach((p) => ratedIdsRef.current.add(String(resolveProductId(p))));
    const entries = await Promise.all(
      fresh.map(async (p) => {
        const id = String(resolveProductId(p));
        try {
          const fb = await api.getCatalogProductFeedback(id);
          if (!fb?.total_reviews) return null;
          return [
            id,
            { average: fb.average_rating ?? 0, total: fb.total_reviews ?? 0 },
          ] as const;
        } catch {
          return null;
        }
      }),
    );
    setRatings((prev) => ({
      ...prev,
      ...Object.fromEntries(entries.filter(Boolean) as any),
    }));
  }, []);

  useEffect(() => {
    const id = (user as any)?.admin_id ?? (user as any)?.referral_admin_id;
    setLinkedAdminId(id ?? null);
  }, [user]);

  const getProductId = useCallback(resolveProductId, []);

  const cartRef = useRef<CartItem[]>([]);
  cartRef.current = cart;

  const saveCartNow = useCallback(async () => {
    if (!cartHydratedRef.current || !userIdRef.current) return;
    const current = cartRef.current;
    const sig = cartSignature(current);
    if (sig === lastSavedRef.current) return;
    try {
      await api.saveCart(
        current.map((i) => ({
          product_id: String(getProductId(i.product)),
          quantity: i.quantity,
        })),
      );
      lastSavedRef.current = sig;
    } catch (e) {
      console.log("[Cart] save failed", e);
    }
  }, [getProductId]);

  const syncCartFromServer = useCallback(async () => {
    const requestedFor = userIdRef.current;
    const rows = await api.getCart();
    if (userIdRef.current !== requestedFor) return;
    const list = Array.isArray(rows) ? rows : [];
    const byId = new Map(list.map((r) => [String(r.product_id), r]));
    const isFirstLoad = !cartHydratedRef.current;

    if (isFirstLoad) {
      const fromDb: CartItem[] = list
        .filter((r) => r.product)
        .map((r) => ({
          id: String(r.product_id),
          product: r.product,
          quantity: clampToStock(r.product, r.quantity),
          pattern: "buy_once",
          customDays: [],
        }));

      lastSavedRef.current = cartSignature(fromDb);

      setCart((prev) => {
        const map = new Map(fromDb.map((i) => [getProductId(i.product), i]));
        prev.forEach((p) => {
          const pid = getProductId(p.product);
          const ex = map.get(pid);
          if (ex)
            ex.quantity = clampToStock(ex.product, ex.quantity + p.quantity);
          else map.set(pid, p);
        });
        return Array.from(map.values());
      });
      cartHydratedRef.current = true;
      return;
    }

    setCart((prev) =>
      prev.map((item) => {
        const row = byId.get(String(getProductId(item.product)));
        if (!row) return item;
        const product = row.product
          ? row.product
          : { ...item.product, is_available: false, stock: 0 };
        return {
          ...item,
          product,
          quantity: clampToStock(product, item.quantity),
        };
      }),
    );
  }, [getProductId]);

  useEffect(() => {
    if (!isFocused || !userId) return;
    void syncCartFromServer().catch((e) =>
      console.log("[Cart] sync failed", e),
    );
  }, [isFocused, userId, syncCartFromServer]);
  // debounce save
  useEffect(() => {
    if (!cartHydratedRef.current) return;
    const t = setTimeout(() => void saveCartNow(), 300);
    return () => clearTimeout(t);
  }, [cart, saveCartNow]);

  useEffect(() => {
    if (!isFocused) void saveCartNow();
  }, [isFocused, saveCartNow]);

  useEffect(() => {
    api.setCartFlusher(saveCartNow);
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") void saveCartNow();
    });
    return () => {
      sub.remove();
      void saveCartNow();
      api.setCartFlusher(null);
    };
  }, [saveCartNow]);

  useProductVisibilitySync(linkedAdminId ?? undefined, async () => {
    const rows = await api.getCatalogProducts(
      linkedAdminId ?? undefined,
      selectedCategory || undefined,
    );
    setProducts(rows);
    setQuickAddProduct((previous) =>
      previous
        ? rows.find((row) => getProductId(row) === getProductId(previous)) ||
          null
        : null,
    );
    setSubscribeProduct((previous) =>
      previous
        ? rows.find((row) => getProductId(row) === getProductId(previous)) ||
          null
        : null,
    );
  });

  const fetchData = useCallback(async () => {
    try {
      const [prods, cats, wallet, content, appSettings] = await Promise.all([
        api.getCatalogProducts(
          linkedAdminId ?? undefined,
          selectedCategory || undefined,
        ),
        api.getCategories(),
        api.getWallet(),
        api.getCatalogContent().catch(() => null),
        api.getCustomerAppSettings().catch(() => ({
          payment_methods: DEFAULT_PAYMENT_METHODS,
        })),
      ]);
      if (!cutoffsLoadedRef.current) {
        cutoffsLoadedRef.current = true;
        try {
          const cutoffs = await fetchCutoffsForProducts(
            prods || [],
            linkedAdminId,
          );
          setOrderCutoffs(cutoffs || []);
        } catch {
          cutoffsLoadedRef.current = false;
        }
      }
      // const cutoffs = await fetchCutoffsForProducts(prods || [], linkedAdminId);
      const windows = await fetchDeliveryWindowsForProducts(
        prods || [],
        linkedAdminId,
      );
      setProducts(prods);
      void fetchRatings(prods || []);
      setCategories(cats);
      setWalletBalance(wallet.available_balance ?? wallet.balance ?? 0);
      setCatalogSlides(mapContentToSlides(content?.data || []));
      setPaymentMethods(normalizePaymentMethods(appSettings));
      // setOrderCutoffs(cutoffs || []);
      setDeliveryWindows(windows || []);
      await fetchSubs();
    } catch {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedCategory, fetchSubs, linkedAdminId, fetchRatings]);

  useEffect(() => {
    if (!isFocused) return;
    let current = true;
    Promise.all([
      api.getPopularProductIds(linkedAdminId ?? undefined).catch(() => []),
      api.getOrders().catch(() => []),
    ]).then(([popular, orders]) => {
      if (!current) return;
      setPopularIds(popular);
      const bought = [...orders]
        .filter(
          (order: any) =>
            order.status === "delivered" ||
            (!["cancelled", "canceled", "rejected", "skipped"].includes(
              order.status,
            ) &&
              ["paid", "settled"].includes(order.payment_status)),
        )
        .sort(
          (a: any, b: any) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        );
      setRecentBoughtIds([
        ...new Set<string>(
          bought.flatMap((order: any) =>
            (order.items || []).map((item: any) => String(item.product_id)),
          ),
        ),
      ]);
    });
    return () => {
      current = false;
    };
  }, [isFocused, linkedAdminId, user?.id]);

  useEffect(() => {
    if (!products.length) return;

    const latestById = new Map(
      products
        .map((product) => [getProductId(product), product] as const)
        .filter(([id]) => Boolean(id)),
    );

    setQuickAddProduct((prev) => {
      if (!prev) return prev;
      return latestById.get(getProductId(prev)) || prev;
    });
    setSubscribeProduct((prev) => {
      if (!prev) return prev;
      return latestById.get(getProductId(prev)) || prev;
    });
    setCart((prev) =>
      prev.map((item) => {
        const latestProduct = latestById.get(getProductId(item.product));
        return latestProduct ? { ...item, product: latestProduct } : item;
      }),
    );
  }, [products, getProductId]);

  useEffect(() => {
    if (!isFocused) return;
    void fetchData().catch(() => undefined);
  }, [isFocused, fetchData]);

  useEffect(() => {
    if (!isFocused) return;
    // payment methods are already loaded in fetchData
  }, [isFocused]);

  useEffect(() => {
    if (!isFocused) return;
    // delivery windows are already loaded in fetchData, no refetch here
  }, [isFocused]);

  useEffect(() => {
    if (!addToCartProduct) return;
    try {
      const p = JSON.parse(decodeURIComponent(String(addToCartProduct)));
      if (!p) return;
      const qty = Number(addToCartQty) || 1;
      const productId = getProductId(p);
      if (!productId) return;
      setCart((prev) => {
        const existingIndex = prev.findIndex(
          (item) => getProductId(item.product) === productId,
        );
        if (existingIndex > -1) {
          const updated = [...prev];
          updated[existingIndex].quantity += qty;
          return updated;
        }
        return [
          ...prev,
          {
            id: `${productId}_${Date.now()}`,
            product: p,
            quantity: qty,
            pattern: "buy_once",
            customDays: [],
          },
        ];
      });
      showToast(p.name, false);
      setTimeout(() => setCartVisible(true), 400);
    } catch {}
  }, [addToCartProduct, addToCartQty, getProductId]);

  const onRefresh = () => {
    setRefreshing(true);
    void fetchData().catch(() => {
      setRefreshing(false);
    });
  };

  const showToast = (name: string, sub: boolean, message?: string) => {
    setToastProduct(name);
    setToastIsSub(sub);
    setToastMessage(message);
    setToastVisible(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastVisible(false), 2800);
  };

  const showCutoffPopupIfBlocked = useCallback(
    (product: any) => {
      const rule = getOrderCutoffForProduct(product, orderCutoffs);
      if (!rule || !isOrderCutoffPassed(rule)) return false;
      Alert.alert(
        "Order cut-off time passed",
        getOrderCutoffBlockedMessage(product, rule),
        [{ text: "Got it" }],
      );
      return true;
    },
    [orderCutoffs],
  );

  const handleToggleWishlist = async (product: any) => {
    const id = String(resolveProductId(product));
    if (!id || id === "null") return;
    const wasLiked = wishlistIds.has(id);

    setWishlistIds((prev) => {
      const next = new Set(prev);
      wasLiked ? next.delete(id) : next.add(id);
      return next;
    });
    setWishToastTitle(
      wasLiked ? "Removed from favourites" : "Added to favourites",
    );
    setWishToastName(product.name);
    setWishToastKey((k) => k + 1);
    setWishToastVisible(true);

    try {
      const res = await api.toggleWishlist(id);
      setWishlistIds((prev) => {
        const next = new Set(prev);
        res.wishlisted ? next.add(id) : next.delete(id);
        return next;
      });
    } catch {
      setWishlistIds((prev) => {
        const next = new Set(prev);
        wasLiked ? next.add(id) : next.delete(id);
        return next;
      });
      setWishToastVisible(false);
      Alert.alert(
        "Couldn't update favourites",
        "Please check your connection and try again.",
      );
    }
  };

  const handleAddToCart = (p: any, qty: number = 1) => {
    if (showCutoffPopupIfBlocked(p)) return;
    const avail = productStock(p, Infinity);
    if (productStock(p) === 0) {
      alert("Out of stock");
      return;
    }

    setCart((prev) => {
      const productId = getProductId(p);
      if (!productId) {
        Alert.alert(
          "Product unavailable",
          "This product could not be added. Please refresh and try again.",
        );
        return prev;
      }
      const existingIndex = prev.findIndex(
        (item) => getProductId(item.product) === productId,
      );

      if (existingIndex > -1) {
        const updatedCart = [...prev];
        const nextQty = updatedCart[existingIndex].quantity + qty;
        if (nextQty > avail) {
          alert(`Only ${avail} items available`);
          return prev;
        }
        updatedCart[existingIndex].quantity = nextQty;
        return updatedCart;
      }
      if (qty > avail) {
        alert(`Only ${avail} items available`);
        return prev;
      }
      return [
        ...prev,
        {
          id: `${productId}_${Date.now()}`,
          product: p,
          quantity: qty,
          pattern: "buy_once",
          customDays: [],
        },
      ];
    });

    showToast(p.name, false);
    setTimeout(() => setCartVisible(true), 300);
  };

  const openProductDetails = (product: any) => {
    router.push({
      pathname: "/(customer)/product-details",
      params: {
        id: product.id || product._id,
        product: encodeURIComponent(JSON.stringify(product)),
      },
    } as any);
  };

  const handleDairyBuyOnce = (p: any) => {
    if (showCutoffPopupIfBlocked(p)) return;
    if (productStock(p) === 0) {
      alert("Out of stock");
      return;
    }
    setQuickAddProduct(p);
    setQuickAddVisible(true);
  };

  /*const handleSubscribe = (p: any) => {
    if (!requireCustomerName(user?.name, () => router.push("/(customer)/edit-profile" as any))) return;
    if (showCutoffPopupIfBlocked(p)) return;
    if (productStock(p) === 0) {
      alert("Out of stock");
      return;
    }
    setSubscribeProduct(p);
    setSubscribeVisible(true);
  };

  const handleSubscribe = (p: any) => {
    const existing = findActiveSubscriptionForProduct(p);
    if (existing) {
      setExistingSubProduct(p);
      setExistingSub(existing);
      setExistingSubVisible(true);
      return;
    }
    startNewSubscription(p);
  }; */

  // Does the customer already have an active recurring subscription for this product?
  const findActiveSubscriptionForProduct = (p: any) => {
    const pid = String(resolveProductId(p));
    if (!pid || pid === "null") return null;
    return (
      activeSubscriptions.find(
        (s: any) =>
          s.pattern !== "buy_once" &&
          ((s.items || []).some((i: any) => String(i.product_id) === pid) ||
            String(s.product_id ?? s.product?.id ?? "") === pid),
      ) || null
    );
  };

  // Original flow: open the subscribe modal for a new subscription
  const startNewSubscription = (p: any, qty: number = 1) => {
    if (
      !requireCustomerName(user?.name, () =>
        router.push("/(customer)/edit-profile" as any),
      )
    )
      return;
    if (showCutoffPopupIfBlocked(p)) return;
    if (productStock(p) === 0) {
      alert("Out of stock");
      return;
    }
    setSubscribeQty(qty);
    setSubscribeProduct(p);
    setSubscribeVisible(true);
  };

  // Entry point from the product card
  const handleSubscribe = (p: any, qty: number = 1) => {
    const existing = findActiveSubscriptionForProduct(p);
    if (existing) {
      setExistingSubProduct(p);
      setExistingSub(existing);
      setExistingSubVisible(true);
      return;
    }
    startNewSubscription(p, qty);
  };

  const handleEditSubscriptionQty = async (
    qty: number,
    scope: "today" | "all",
  ) => {
    if (!existingSub || !existingSubProduct) return;

    const pid = String(resolveProductId(existingSubProduct));
    const avail = productStock(existingSubProduct, Infinity);

    if (qty > avail) {
      alert(`Only ${avail} available`);
      return;
    }

    setEditQtySubmitting(true);

    try {
      if (scope === "today") {
        if (showCutoffPopupIfBlocked(existingSubProduct)) return;

        await api.addSubscriptionModification(
          existingSub.id,
          dateToString(new Date()),
          qty,
        );

        setEditQtyVisible(false);

        showToast(
          existingSubProduct.name,
          true,
          ` quantity for today set to ${qty}`,
        );

        await fetchSubs();
        return;
      }

      // Update quantity for the entire subscription
      const items = (existingSub.items || []).map((i: any) => {
        const quantity = String(i.product_id) === pid ? qty : i.quantity;

        return {
          product_id: i.product_id,
          quantity,
          price: i.price,
          amount: i.price * quantity,
        };
      });

      const oldQty =
        (existingSub.items || []).find((i: any) => String(i.product_id) === pid)
          ?.quantity ?? 0;

      await api.editSubscription(existingSub.id, { items });

      setEditQtyVisible(false);

      showToast(
        existingSubProduct.name,
        true,
        qty > oldQty
          ? ` quantity increased to ${qty}`
          : ` quantity decreased to ${qty}`,
      );

      await fetchSubs();
    } catch (e: any) {
      Alert.alert(
        "Couldn't update quantity",
        e?.message || "Please try again.",
      );
    } finally {
      setEditQtySubmitting(false);
    }
  };

  const handleQuickAddConfirm = async (qty: number) => {
    if (!quickAddProduct) return;
    if (showCutoffPopupIfBlocked(quickAddProduct)) return;
    const avail = productStock(quickAddProduct);
    if (qty > avail) {
      alert(`Only ${avail} available`);
      return;
    }
    setQuickAddSubmitting(true);
    await new Promise((r) => setTimeout(r, 100));

    // --- REPLACE SETCART WITH THIS SAFE VERSION ---
    setCart((prev) => {
      const productId = getProductId(quickAddProduct);
      if (!productId) {
        Alert.alert(
          "Product unavailable",
          "This product could not be added. Please refresh and try again.",
        );
        return prev;
      }
      const existingIndex = prev.findIndex(
        (item) => getProductId(item.product) === productId,
      );

      if (existingIndex > -1) {
        const updatedCart = [...prev];
        const newQty = updatedCart[existingIndex].quantity + qty;

        if (newQty > productStock(quickAddProduct, Infinity)) {
          alert(`Only ${quickAddProduct.stock} items available`);
          return prev;
        }

        updatedCart[existingIndex].quantity = newQty;
        return updatedCart;
      } else {
        return [
          ...prev,
          {
            id: `${productId}_${Date.now()}`,
            product: quickAddProduct,
            quantity: qty,
            pattern: "buy_once",
            customDays: [],
          },
        ];
      }
    });
    // ----------------------------------------------

    setQuickAddVisible(false);
    showToast(quickAddProduct.name, false);
    setTimeout(() => setCartVisible(true), 300);
    setQuickAddSubmitting(false);
  };

  const handleRemove = (id: string) =>
    setCart((p) => p.filter((c) => c.id !== id));
  const handleUpdateQty = (id: string, qty: number) => {
    setCart((p) =>
      p.map((c) => {
        if (c.id !== id) return c;
        const m = productStock(c.product, Infinity);
        if (qty > m) {
          alert(`Only ${m} available`);
          return c;
        }
        return { ...c, quantity: qty };
      }),
    );
  };

  const loyalty = useLoyaltyQuote(quoteItems(cart));
  const cartTotal = loyalty.data?.total ?? getPayableTotal(cart);

  // ── FIXED: All cart items go as ONE buy_once subscription
  const handlePlaceOrder = async (
    paymentMethod: PaymentMethod,
    serviceSlot?: string,
  ) => {
    if (
      !requireCustomerName(user?.name, () => {
        setCartVisible(false);
        router.push("/(customer)/edit-profile" as any);
      })
    )
      return;
    if (!loyalty.ready) {
      Alert.alert(
        "Check total",
        loyalty.error || "Please wait while pricing is calculated.",
      );
      return;
    }
    console.log("[Cart] handlePlaceOrder started", {
      paymentMethod,
      itemCount: cart.length,
      cartTotal,
      selectedAddressId: selectedAddress?.id ?? null,
    });
    const bad = cart.filter(
      (i) => isUnavailable(i.product) || i.quantity > (i.product.stock ?? 0),
    );
    if (bad.length) {
      Alert.alert(
        "Cart me unavailable items",
        `${bad.map((i) => i.product.name).join(", ")} abhi available nahi hain. Inhe remove karein ya stock aane ka wait karein.`,
      );
      return;
    }
    const blockedItem = cart.find((item) => {
      const rule = getOrderCutoffForProduct(item.product, orderCutoffs);
      return Boolean(rule && isOrderCutoffPassed(rule));
    });
    if (blockedItem) {
      const rule = getOrderCutoffForProduct(blockedItem.product, orderCutoffs);
      Alert.alert(
        "Order cut-off time passed",
        getOrderCutoffBlockedMessage(blockedItem.product, rule!),
        [{ text: "Got it" }],
      );
      return;
    }
    if (!paymentMethods[paymentMethod]) {
      Alert.alert(
        "Payment method unavailable",
        "Please choose another payment method for this farm.",
      );
      return;
    }
    if (!hasCompleteDeliveryAddress(selectedAddress)) {
      Alert.alert(
        "Delivery address required",
        "Please add your complete delivery address before choosing payment.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Add Address",
            onPress: () => {
              setCartVisible(false);
              openAddressRequired(router);
            },
          },
        ],
      );
      return;
    }
    if (
      selectedAddress?.id &&
      selectedAddress.id !== (user?.address as any)?.id
    ) {
      const saved = await handleSelectDeliveryAddress(selectedAddress);
      if (!saved) return;
    }
    if (paymentMethod === "wallet" && walletBalance < cartTotal) {
      setWalletErrorVisible(true);
      return;
    }
    if (paymentMethod === "online" && !canUseRazorpayNativeModule()) {
      Alert.alert(
        "Development build needed",
        "Online payments cannot run inside Expo Go. Please use the installed development build, or choose another payment method.",
      );
      return;
    }
    setSubmitting(true);
    const placedCount = cart.length;
    try {
      let paymentId: string | undefined;
      const orderItems = cart.map((item) => {
        const productId = getProductId(item.product);
        return {
          product_id: productId,
          quantity: item.quantity,
          price: item.product.price,
          amount: item.product.price * item.quantity,
        };
      });
      if (orderItems.some((item) => !item.product_id)) {
        Alert.alert(
          "Product unavailable",
          "One or more cart products could not be identified. Please refresh and add them again.",
        );
        return;
      }
      const payload: Parameters<typeof api.createSubscription>[0] = {
        items: orderItems as Parameters<
          typeof api.createSubscription
        >[0]["items"],
        quoted_total: loyalty.data?.total,
        ...loyalty.couponPayload,
        pattern: "buy_once",
        custom_days: null,
        start_date: tomorrow,
        end_date: tomorrow,
        delivery_slot: serviceSlot || "morning",
        payment_method: paymentMethod,
      };
      // Single subscription with all cart items bundled together
      if (paymentMethod === "online") {
        const RazorpayCheckout = require("react-native-razorpay").default;
        const order = await api.createSubscriptionRazorpayOrder(payload);
        const checkoutResult = await RazorpayCheckout.open({
          key: order.key_id,
          amount: order.amount,
          currency: order.currency || "INR",
          name: order.name || "Gau Satva",
          description: order.description || "Order payment",
          order_id: order.order_id,
          prefill: {
            name: user?.name || "Gau Satva Customer",
            email: user?.email || "",
            contact: getRazorpayContact(user?.phone),
          },
          method: { upi: true, card: true, netbanking: true, wallet: true },
          theme: { color: Colors.primary },
          retry: { enabled: true, max_count: 1 },
        });
        await api.verifySubscriptionRazorpayPayment({
          razorpay_order_id: checkoutResult.razorpay_order_id,
          razorpay_payment_id: checkoutResult.razorpay_payment_id,
          razorpay_signature: checkoutResult.razorpay_signature,
        });
        paymentId = checkoutResult.razorpay_payment_id;
      } else {
        await api.createSubscription(payload);
      }

      selectCoupon(loyalty.selectionKey);
      setSuccessItemCount(placedCount);
      setCart([]);
      api.clearCart().catch(() => undefined);
      setCartVisible(false);
      setSuccessIsSub(false);
      api
        .getWallet()
        .then((w) => setWalletBalance(w.available_balance ?? w.balance ?? 0))
        .catch(() => {});
      await fetchData();
      router.push({
        pathname: "/(customer)/order-success",
        params: {
          amount: String(cartTotal),
          items: String(placedCount),
          method: paymentMethod,
          type: "order",
          ...(paymentId ? { paymentId } : {}),
        },
      } as any);
    } catch (e: any) {
      if (isCutoffError(e)) {
        Alert.alert(
          "Order cut-off time passed",
          e?.message ||
            "Please place this order before the product cut-off time.",
          [{ text: "Got it" }],
        );
        return;
      }
      if (isAddressRequiredError(e)) {
        Alert.alert(
          "Delivery address required",
          "Please add your complete delivery address before choosing payment.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Add Address",
              onPress: () => {
                setCartVisible(false);
                openAddressRequired(router);
              },
            },
          ],
        );
        return;
      }
      setCartVisible(false);
      router.push({
        pathname: "/(customer)/order-failed",
        params: {
          amount: String(cartTotal),
          method: paymentMethod,
          reason: e?.message || "Order failed. Please try again.",
        },
      } as any);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelSub = async (id: string) => {
    setCancelling(id);
    try {
      await api.cancelSubscription(id);
      setActiveSubscriptions((p) => p.filter((s) => s.id !== id));
    } catch {
    } finally {
      setCancelling(null);
    }
  };
  const openBannerDetails = (slide: CatalogSlide) => {
    setSelectedBannerSlide(slide);
    setBannerModalVisible(true);
  };

  const closeBannerModal = () => {
    setBannerModalVisible(false);
    setTimeout(() => setSelectedBannerSlide(null), 300);
  };

  const grouped = useMemo(() => {
    if (selectedCategory) {
      const label =
        categories.find((c) => c.value === selectedCategory)?.label ||
        selectedCategory;
      return [{ value: selectedCategory, label, items: products }];
    }
    const map: Record<string, any[]> = {};
    products.forEach((p) => {
      const c = p.category || "other";
      if (!map[c]) map[c] = [];
      map[c].push(p);
    });
    return Object.entries(map)
      .map(([v, items]) => ({
        value: v,
        label: categories.find((c) => c.value === v)?.label || v,
        items,
      }))
      .sort((a, b) => {
        const rankDiff = categoryRank(a.value) - categoryRank(b.value);
        if (rankDiff !== 0) return rankDiff;
        return a.label.localeCompare(b.label);
      });
  }, [products, selectedCategory, categories]);

  const productAgeNow = useProductAgeClock();
  const discoverySections = useMemo(() => {
    const byId = new Map(
      products.map((product) => [String(resolveProductId(product)), product]),
    );
    return [
      {
        value: "__new",
        label: "Newly Added",
        items: newlyAddedProducts(products, productAgeNow),
      },
      {
        value: "__popular",
        label: "Popular Products",
        items: popularIds.map((id) => byId.get(id)).filter(Boolean),
      },
      {
        value: "__recent",
        label: "Recently Bought",
        items: recentBoughtIds.map((id) => byId.get(id)).filter(Boolean),
      },
    ].filter((section) => section.items.length > 0);
  }, [products, popularIds, recentBoughtIds, productAgeNow]);
  const visibleSections = discoveryView
    ? discoverySections.filter((section) => section.value === discoveryView)
    : selectedCategory
      ? grouped
      : [...discoverySections, ...grouped];
  const sections = orderedSections(
    visibleSections
      .map((section) => ({
        ...section,
        items: section.items.filter(buyableProduct),
      }))
      .filter((section) => section.items.length),
    catalogOrder,
    (section) => section.value,
  );

  const newSlides = useMemo(
    () => (catalogSlides.length > 0 ? catalogSlides : NEWLY_ADDED_SLIDES),
    [catalogSlides],
  );
  const hasUploadedSlides = catalogSlides.length > 0;

  useEffect(() => {
    activeNewSlideRef.current = activeNewSlide;
  }, [activeNewSlide]);

  useEffect(() => {
    if (newSlides.length <= 1) return;
    const iv = setInterval(() => {
      const next = (activeNewSlideRef.current + 1) % newSlides.length;
      newSlidesScrollRef.current?.scrollTo({
        x: next * NEW_BANNER_WIDTH,
        animated: true,
      });
      setActiveNewSlide(next);
    }, 3000);
    return () => clearInterval(iv);
  }, [newSlides.length]);

  const sortedCategories = useMemo(
    () =>
      orderedSections(
        [...categories].sort(
          (a, b) =>
            categoryRank(a.value) - categoryRank(b.value) ||
            String(a.label).localeCompare(String(b.label)),
        ),
        catalogOrder,
        (category) => category.value,
      ),
    [categories, catalogOrder],
  );

  if (loading) return <LoadingScreen />;

  const ListHeader = (
    <>
      <View style={{ height: BANNER_H + insets.top }}>
        {/* Banner slides (full bleed) */}
        <ScrollView
          ref={newSlidesScrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          snapToInterval={NEW_BANNER_WIDTH}
          decelerationRate="fast"
          onMomentumScrollEnd={(event) => {
            const index = Math.round(
              event.nativeEvent.contentOffset.x / NEW_BANNER_WIDTH,
            );
            setActiveNewSlide(index);
          }}
        >
          {newSlides.map((slide) => (
            <View
              key={slide.id}
              style={[mainS.newSlide, { height: BANNER_H + insets.top }]}
            >
              <TouchableOpacity
                style={{ flex: 1 }}
                activeOpacity={0.9}
                onPress={() => openBannerDetails(slide)}
              >
                {hasUploadedSlides ? (
                  <View style={{ flex: 1 }}>
                    <Image
                      source={slide.image}
                      style={mainS.newImageFull}
                      resizeMode="cover"
                    />
                    <LinearGradient
                      colors={["transparent", "rgba(0,0,0,0.7)"]}
                      style={mainS.newCardScrim}
                    />
                    <View style={mainS.newTextBoxFull}>
                      <Text style={mainS.newKicker} numberOfLines={1}>
                        {slide.kicker}
                      </Text>
                      <Text style={mainS.newCardTitle} numberOfLines={1}>
                        {slide.title}
                      </Text>
                      <Text style={mainS.newCardSub} numberOfLines={2}>
                        {slide.subtitle}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <LinearGradient
                    colors={slide.colors as [string, string]}
                    style={[
                      mainS.newCardInner,
                      { paddingTop: insets.top + 80, paddingBottom: 40 },
                    ]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    <View style={mainS.newTextBox}>
                      <Text style={mainS.newKicker} numberOfLines={1}>
                        {slide.kicker}
                      </Text>
                      <Text style={mainS.newCardTitle} numberOfLines={1}>
                        {slide.title}
                      </Text>
                      <Text style={mainS.newCardSub} numberOfLines={2}>
                        {slide.subtitle}
                      </Text>
                    </View>
                    <Image
                      source={slide.image}
                      style={mainS.newImage}
                      resizeMode="contain"
                    />
                    <View style={mainS.newGlow} />
                  </LinearGradient>
                )}
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>

        {/* Top scrim so header stays readable */}
        <LinearGradient
          pointerEvents="none"
          colors={["rgba(0,0,0,0.55)", "transparent"]}
          style={[mainS.topScrim, { height: insets.top + 100 }]}
        />

        {/* Swipe dots inside the image */}
        <View pointerEvents="none" style={mainS.newDotsInside}>
          {newSlides.map((slide, index) => (
            <View
              key={slide.id}
              style={[
                mainS.newDotLight,
                activeNewSlide === index && mainS.newDotLightActive,
              ]}
            />
          ))}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={mainS.chips}
        style={{ flexShrink: 0 }}
      >
        <TouchableOpacity
          style={[mainS.chip, !selectedCategory && mainS.chipActive]}
          onPress={() => {
            setSelectedCategory(null);
            setDiscoveryView(null);
          }}
        >
          <Text
            style={[mainS.chipTxt, !selectedCategory && mainS.chipTxtActive]}
          >
            All
          </Text>
        </TouchableOpacity>
        {sortedCategories.map((cat) => (
          <TouchableOpacity
            key={cat.value}
            style={[
              mainS.chip,
              selectedCategory === cat.value && mainS.chipActive,
            ]}
            onPress={() => {
              setSelectedCategory(cat.value);
              setDiscoveryView(null);
            }}
          >
            <Text
              style={[
                mainS.chipTxt,
                selectedCategory === cat.value && mainS.chipTxtActive,
              ]}
            >
              {cat.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </>
  );

  return (
    <SafeAreaView style={mainS.container} edges={[]}>
      <FlatList
        onScroll={onListScroll}
        scrollEventThrottle={16}
        data={sections}
        keyExtractor={(i) => i.value}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={
          <View style={mainS.empty}>
            <Ionicons name="cube-outline" size={32} color={T.faint} />
            <Text style={mainS.emptyTxt}>No products found</Text>
          </View>
        }
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        renderItem={({ item }) => (
          <CategorySection
            value={item.value}
            label={item.label}
            items={item.items}
            cart={cart}
            onBuyOnce={handleDairyBuyOnce}
            onSubscribe={handleSubscribe}
            onAddToCart={handleAddToCart}
            onOpenDetails={openProductDetails}
            cutoffRules={orderCutoffs}
            deliveryWindows={deliveryWindows}
            ratings={ratings}
            wishlistIds={wishlistIds} // <-- ADD
            onToggleWishlist={handleToggleWishlist} // <-- ADD
            expanded={Boolean(selectedCategory || discoveryView)}
            onViewAll={
              !selectedCategory && !discoveryView
                ? () => {
                    if (item.value.startsWith("__"))
                      setDiscoveryView(item.value);
                    else setSelectedCategory(item.value);
                  }
                : undefined
            }
          />
        )}
      />

      <View
        pointerEvents="none"
        style={[
          mainS.stripBg,
          { height: insets.top + 52, opacity: headerSolid ? 1 : 0 },
        ]}
      />
      <Animated.View
        pointerEvents="box-none"
        style={[
          mainS.overlayHeader,
          {
            paddingTop: insets.top + 10,
            opacity: headerAnim,
            transform: [
              {
                translateY: headerAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-(insets.top + 70), 0],
                }),
              },
            ],
          },
        ]}
      >
        <View style={mainS.headerTop} pointerEvents="box-none">
          <TouchableOpacity
            style={[mainS.walletBtn, headerSolid && mainS.btnSolid]}
            activeOpacity={0.7}
            onPress={() => router.push("/(customer)/wallet" as any)}
          >
            <Ionicons
              name="wallet-outline"
              size={15}
              color={headerSolid ? T.text : "#fff"}
            />
            <Text
              style={[mainS.walletBtnTxt, headerSolid && { color: T.text }]}
            >
              ₹{walletBalance.toFixed(0)}
            </Text>
          </TouchableOpacity>

          <View style={mainS.headerBtns}>
            <TouchableOpacity
              style={[mainS.bannerIconBtn, headerSolid && mainS.btnSolid]}
              activeOpacity={0.7}
              onPress={() => router.push("/(customer)/wishlist" as any)}
            >
              <Ionicons
                name="heart-outline"
                size={16}
                color={headerSolid ? T.text : "#fff"}
              />
              {wishlistIds.size > 0 && (
                <View style={[mainS.dot, { backgroundColor: "#EF4444" }]}>
                  <Text style={mainS.dotTxt}>{wishlistIds.size}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[mainS.bannerIconBtn, headerSolid && mainS.btnSolid]}
              activeOpacity={0.7}
              onPress={() => router.push("/(customer)/product-search" as any)}
            >
              <Ionicons
                name="search-outline"
                size={16}
                color={headerSolid ? T.text : "#fff"}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={[mainS.bannerIconBtn, headerSolid && mainS.btnSolid]}
              activeOpacity={0.7}
              onPress={() => setSubSheetVisible(true)}
            >
              <Ionicons
                name="repeat-outline"
                size={16}
                color={headerSolid ? T.text : "#fff"}
              />
              {activeSubscriptions.length > 0 && (
                <View style={[mainS.dot, { backgroundColor: T.amber }]}>
                  <Text style={mainS.dotTxt}>{activeSubscriptions.length}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[mainS.bannerIconBtn, headerSolid && mainS.btnSolid]}
              activeOpacity={0.7}
              onPress={() => setCartVisible(true)}
            >
              <Ionicons
                name="cart-outline"
                size={16}
                color={headerSolid ? T.text : "#fff"}
              />
              {cart.length > 0 && (
                <View style={[mainS.dot, { backgroundColor: Colors.primary }]}>
                  <Text style={mainS.dotTxt}>{cart.length}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>
      <MiniCartPill cart={cart} onPress={() => setCartVisible(true)} />

      <QuickAddModal
        visible={quickAddVisible}
        product={quickAddProduct}
        walletBalance={walletBalance}
        onClose={() => setQuickAddVisible(false)}
        onConfirm={handleQuickAddConfirm}
        submitting={quickAddSubmitting}
      />

      <SubscribeModal
        visible={subscribeVisible}
        product={subscribeProduct}
        initialQty={subscribeQty}
        walletBalance={walletBalance}
        paymentMethods={paymentMethods}
        cutoffRules={orderCutoffs}
        tomorrow={tomorrow}
        onClose={() => setSubscribeVisible(false)}
        onBrowseCoupons={() => {
          couponReturnTarget.current = "subscription";
          setSubscribeVisible(false);
        }}
        onSuccess={async () => {
          await fetchSubs();
          const wallet = await api.getWallet();
          setWalletBalance(wallet.available_balance ?? wallet.balance ?? 0);
        }}
        onToast={showToast}
      />

      <ExistingSubscriptionModal
        visible={existingSubVisible}
        product={existingSubProduct}
        subscriptionOnly={existingSubProduct?.purchase_type === "subscription"}
        onClose={() => setExistingSubVisible(false)}
        onEditQty={() => {
          setExistingSubVisible(false);
          setTimeout(() => setEditQtyVisible(true), 250);
        }}
        onOrderToday={() => {
          setExistingSubVisible(false);
          const p = existingSubProduct;
          setTimeout(() => handleDairyBuyOnce(p), 250); // qty picker, then added to cart
        }}
        onNewSlot={() => {
          setExistingSubVisible(false);
          const p = existingSubProduct;
          setTimeout(() => startNewSubscription(p), 250);
        }}
      />

      <EditSubscriptionQtyModal
        visible={editQtyVisible}
        product={existingSubProduct}
        currentQty={
          (existingSub?.items || []).find(
            (i: any) =>
              String(i.product_id) ===
              String(resolveProductId(existingSubProduct)),
          )?.quantity ?? 1
        }
        submitting={editQtySubmitting}
        onClose={() => setEditQtyVisible(false)}
        onConfirm={handleEditSubscriptionQty}
      />
      <CartSheet
        visible={cartVisible}
        cart={cart}
        walletBalance={walletBalance}
        paymentMethods={paymentMethods}
        selectedAddress={selectedAddress}
        addresses={addressBook}
        onSelectAddress={handleSelectDeliveryAddress}
        onAddAddress={() => {
          setCartVisible(false);
          openAddressRequired(router);
        }}
        onClose={() => setCartVisible(false)}
        onBrowseCoupons={() => {
          couponReturnTarget.current = "cart";
          setCartVisible(false);
        }}
        onRemove={handleRemove}
        onUpdateQty={handleUpdateQty}
        onPlaceOrder={handlePlaceOrder}
        submitting={submitting}
      />

      <SubscriptionSheet
        visible={subSheetVisible}
        subscriptions={activeSubscriptions}
        onClose={() => setSubSheetVisible(false)}
        onCancel={handleCancelSub}
        cancelling={cancelling}
      />

      <SuccessModal
        visible={successVisible}
        itemCount={successItemCount}
        isSubscription={successIsSub}
        onClose={() => setSuccessVisible(false)}
      />
      <WalletErrorModal
        visible={walletErrorVisible}
        walletBalance={walletBalance}
        orderTotal={cartTotal}
        onClose={() => setWalletErrorVisible(false)}
        onAddMoney={() => {
          setWalletErrorVisible(false);
          setCartVisible(false);
          router.push("/(customer)/wallet" as any);
        }}
      />
      <AddedToCartToast
        visible={toastVisible}
        productName={toastProduct}
        isSubscription={toastIsSub}
        message={toastMessage}
      />
      <WishlistToast
        visible={wishToastVisible}
        triggerKey={wishToastKey}
        title={wishToastTitle}
        productName={wishToastName}
        bottomOffset={cart.length > 0 ? 84 : 20}
        onHide={() => setWishToastVisible(false)}
        onView={() => router.push("/(customer)/wishlist" as any)}
      />
      <BannerDetailsModal
        slide={selectedBannerSlide}
        visible={bannerModalVisible}
        onClose={closeBannerModal}
      />
    </SafeAreaView>
  );
}

const mainS = StyleSheet.create({
  bannerIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.28)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    justifyContent: "center",
    alignItems: "center",
  },
  walletBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.28)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  walletBtnTxt: { fontSize: 12, fontWeight: "700", color: "#fff" },
  overlayHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    zIndex: 20,
  },
  topScrim: { position: "absolute", top: 0, left: 0, right: 0 },
  newDotsInside: {
    position: "absolute",
    bottom: 12,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  newDotLight: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  btnSolid: {
    backgroundColor: "#FFFFFF",
    borderColor: "#EBEBEB",
  },
  stripBg: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: "#F9F8F6", // off-white (same as T.bg)
    borderBottomWidth: 1,
    borderBottomColor: "#EBEBEB",
    zIndex: 19, // just below overlayHeader (zIndex 20)
  },
  newDotLightActive: { width: 18, backgroundColor: "#fff" },
  container: { flex: 1, backgroundColor: T.bg },
  pageHeader: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 8 },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: T.text,
    letterSpacing: -0.5,
  },
  headerBtns: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: T.radius.md,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.border,
    justifyContent: "center",
    alignItems: "center",
  },
  dot: {
    position: "absolute",
    top: -4,
    right: -4,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  dotTxt: { fontSize: 9, fontWeight: "800", color: "#fff" },
  headerSub: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  productCount: { fontSize: 12, color: T.muted },
  walletPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary + "12",
    borderRadius: T.radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  walletTxt: { fontSize: 11, fontWeight: "700", color: Colors.primary },
  newSection: {
    marginHorizontal: 20,
    marginTop: 6,
    marginBottom: 2,
  },
  newSlide: { width: NEW_BANNER_WIDTH },
  newCard: {
    height: 150,
    borderRadius: 24,
    overflow: "hidden",
    shadowColor: "#123524",
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  newCardInner: {
    flex: 1,
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "flex-start",
  },
  newCardFull: { flex: 1 },
  newImageFull: { width: "100%", height: "100%" },
  newCardScrim: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 140,
  },
  newTextBoxFull: {
    position: "absolute",
    left: 18,
    right: 18,
    bottom: 34, // was 14
    zIndex: 2,
  },
  newTextBox: { flex: 1, zIndex: 2 },
  newKicker: {
    fontSize: 10,
    fontWeight: "900",
    color: "#bbf7d0",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  newCardTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#fff",
    letterSpacing: -0.6,
    maxWidth: 190,
  },
  newCardSub: {
    fontSize: 11.5,
    color: "rgba(255,255,255,0.76)",
    fontWeight: "600",
    marginTop: 7,
    lineHeight: 16,
    maxWidth: 190,
  },
  newImage: {
    width: 120,
    height: 100,
    marginRight: -6,
    marginTop: 10,
    zIndex: 2,
  },
  newGlow: {
    position: "absolute",
    right: -35,
    bottom: -45,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(187,247,208,0.18)",
  },
  newDots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginTop: 9,
  },
  newDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#D1D5DB",
  },
  newDotActive: { width: 18, backgroundColor: Colors.primary },
  chips: { paddingHorizontal: 20, paddingVertical: 10, gap: 7 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: T.radius.full,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.border,
  },
  chipActive: { backgroundColor: T.text, borderColor: T.text },
  chipTxt: { fontSize: 12, fontWeight: "600", color: T.muted },
  chipTxtActive: { color: "#fff" },
  empty: { alignItems: "center", paddingTop: 70, gap: 8 },
  emptyTxt: { fontSize: 13, color: T.faint, fontWeight: "500" },
});
// add pop-up to confirm order placement - 02-09-26
