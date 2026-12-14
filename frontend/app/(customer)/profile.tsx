import { FaqLink } from "../../src/components/FaqScreen";
import { SupportLink } from "../../src/components/SupportScreen";
import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Animated,
  Dimensions,
  Image,
  Alert,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useIsFocused } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Calendar } from "react-native-calendars";
import { useAuth } from "../../src/contexts/AuthContext";
import { api } from "../../src/services/api";
import { tomorrowDate } from "../../src/utils/localTaskDate";
import { Colors } from "../../src/constants/colors";
import Button from "../../src/components/Button";
import Input from "../../src/components/Input";
import { APP_VERSION } from "../../src/services/useVersionCheck";
import CropModal from "../../src/components/CropModal";
import Svg, { Path, Circle, Ellipse, Rect, G } from "react-native-svg";

import {
  formatDeliveryAddress,
  hasCompleteDeliveryAddress,
} from "../../src/utils/address";

const { width } = Dimensions.get("window");
const COVER_URL =
  "https://panditjeeweb02.blob.core.windows.net/banners/gausatv-logo.jpeg";

// ─── Custom Alert ─────────────────────────────────────────────────────────────

type AlertAction = {
  text: string;
  style?: "default" | "cancel" | "destructive";
  onPress?: () => void;
};
type AlertConfig = {
  visible: boolean;
  icon?: string;
  iconColor?: string;
  iconBg?: string;
  title: string;
  message: string;
  actions: AlertAction[];
};

const emptyAddress = () => ({
  id: `addr_${Date.now()}`,
  label: "home",
  is_default: true,
  tower: "",
  flat: "",
  floor: "",
  area: "",
  city: "",
  pincode: "",
  landmark: "",
});

const normalizeAddressBook = (user: any) => {
  const addresses = Array.isArray(user?.addresses) ? user.addresses : [];
  const withIds = addresses.map((address: any, index: number) => ({
    id: address.id || `addr_${index}_${Date.now()}`,
    is_default: false,
    ...address,
  }));
  if (!withIds.length && user?.address) {
    withIds.push({
      id: user.address.id || "addr_default",
      label: user.address.label || "home",
      is_default: true,
      ...user.address,
    });
  }
  if (withIds.length && !withIds.some((address: any) => address.is_default)) {
    withIds[0].is_default = true;
  }
  return withIds;
};

// ─── Hero Milk Background ──────────────────────────────────────────────────
function HeroMilkBackground() {
  return (
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 220"
        preserveAspectRatio="xMidYMid slice"
      >
        {/* base tint */}
        <Rect
          x="0"
          y="0"
          width="400"
          height="220"
          fill="#FF8E57"
          opacity={0.06}
        />

        {/* soft wave band */}
        <Path
          d="M0 40 Q100 10 200 35 Q300 60 400 25 L400 0 L0 0 Z"
          fill="#FF8E57"
          opacity={0.1}
        />
        <Path
          d="M0 190 Q100 165 200 185 Q300 205 400 175 L400 220 L0 220 Z"
          fill="#FF8E57"
          opacity={0.08}
        />

        {/* milk bottle - left of center */}
        <G transform="translate(100, 55)">
          <Path
            d="M0 5 h14 v10 l6 8 v50 a6 6 0 0 1 -6 6 h-14 a6 6 0 0 1 -6 -6 v-50 l6 -8 z"
            fill="#FF8E57"
            opacity={0.16}
          />
          <Rect
            x="2"
            y="7"
            width="10"
            height="8"
            rx="1.5"
            fill="#FF8E57"
            opacity={0.22}
          />
        </G>

        {/* milk bottle - right of center, bigger */}
        <G transform="translate(280, 30)">
          <Path
            d="M0 20 h20 v14 l8 10 v70 a8 8 0 0 1 -8 8 h-20 a8 8 0 0 1 -8 -8 v-70 l8 -10 z"
            fill="#FF8E57"
            opacity={0.14}
          />
          <Rect
            x="3"
            y="23"
            width="14"
            height="10"
            rx="2"
            fill="#FF8E57"
            opacity={0.2}
          />
        </G>

        {/* milk drops */}
        <Path
          d="M130 30 q6 10 0 16 a6 6 0 0 1 -6 -16 z"
          fill="#FF8E57"
          opacity={0.2}
        />
        <Circle cx="220" cy="150" r="7" fill="#FF8E57" opacity={0.15} />
        <Circle cx="160" cy="165" r="5" fill="#FF8E57" opacity={0.18} />
        <Circle cx="270" cy="55" r="4" fill="#FF8E57" opacity={0.2} />

        {/* leaf accents */}
        <Ellipse
          cx="200"
          cy="20"
          rx="10"
          ry="5"
          fill="#FF8E57"
          opacity={0.12}
        />
        <Ellipse
          cx="140"
          cy="195"
          rx="12"
          ry="5"
          fill="#FF8E57"
          opacity={0.1}
        />
      </Svg>
    </View>
  );
}

// ─── Screen Background ─────────────────────────────────────────────────────
function ScreenBackground() {
  const ORANGE = "#FF8E57";
  const GREEN = "#4CAF50";
  return (
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 800"
        preserveAspectRatio="xMidYMid slice"
      >
        {/* big soft circles */}
        <Circle cx="380" cy="60" r="130" fill={ORANGE} opacity={0.07} />
        <Circle cx="-20" cy="420" r="110" fill={GREEN} opacity={0.06} />
        <Circle cx="400" cy="640" r="120" fill={ORANGE} opacity={0.06} />

        {/* bottom wave */}
        <Path
          d="M0 730 Q100 700 200 725 Q300 750 400 715 L400 800 L0 800 Z"
          fill={GREEN}
          opacity={0.07}
        />
        <Path
          d="M0 765 Q120 740 220 762 Q320 784 400 752 L400 800 L0 800 Z"
          fill={ORANGE}
          opacity={0.08}
        />

        {/* milk bottle – left */}
        <G transform="translate(18, 300) rotate(-12)">
          <Path
            d="M0 5 h14 v10 l6 8 v50 a6 6 0 0 1 -6 6 h-14 a6 6 0 0 1 -6 -6 v-50 l6 -8 z"
            fill={ORANGE}
            opacity={0.13}
          />
          <Rect
            x="2"
            y="7"
            width="10"
            height="8"
            rx="1.5"
            fill={ORANGE}
            opacity={0.2}
          />
        </G>

        {/* milk bottle – right */}
        <G transform="translate(340, 500) rotate(10)">
          <Path
            d="M0 5 h14 v10 l6 8 v50 a6 6 0 0 1 -6 6 h-14 a6 6 0 0 1 -6 -6 v-50 l6 -8 z"
            fill={GREEN}
            opacity={0.12}
          />
          <Rect
            x="2"
            y="7"
            width="10"
            height="8"
            rx="1.5"
            fill={GREEN}
            opacity={0.18}
          />
        </G>

        {/* milk drops */}
        <Path
          d="M60 170 q7 12 0 19 a7 7 0 0 1 -7 -19 z"
          fill={ORANGE}
          opacity={0.16}
        />
        <Path
          d="M350 250 q6 10 0 16 a6 6 0 0 1 -6 -16 z"
          fill={GREEN}
          opacity={0.15}
        />
        <Path
          d="M90 620 q7 12 0 19 a7 7 0 0 1 -7 -19 z"
          fill={ORANGE}
          opacity={0.14}
        />
        <Path
          d="M300 700 q6 10 0 16 a6 6 0 0 1 -6 -16 z"
          fill={GREEN}
          opacity={0.13}
        />

        {/* leaves */}
        <Ellipse
          cx="40"
          cy="480"
          rx="14"
          ry="6"
          fill={GREEN}
          opacity={0.12}
          transform="rotate(-30 40 480)"
        />
        <Ellipse
          cx="360"
          cy="380"
          rx="14"
          ry="6"
          fill={GREEN}
          opacity={0.12}
          transform="rotate(25 360 380)"
        />
        <Ellipse
          cx="200"
          cy="580"
          rx="12"
          ry="5"
          fill={ORANGE}
          opacity={0.1}
          transform="rotate(-15 200 580)"
        />

        {/* small dots */}
        <Circle cx="120" cy="260" r="3" fill={ORANGE} opacity={0.22} />
        <Circle cx="270" cy="330" r="4" fill={GREEN} opacity={0.2} />
        <Circle cx="150" cy="450" r="3" fill={GREEN} opacity={0.2} />
        <Circle cx="320" cy="590" r="3" fill={ORANGE} opacity={0.22} />
        <Circle cx="70" cy="700" r="4" fill={ORANGE} opacity={0.2} />
        <Circle cx="250" cy="120" r="3" fill={GREEN} opacity={0.2} />
      </Svg>
    </View>
  );
}
function CustomAlert({
  config,
  onDismiss,
}: {
  config: AlertConfig;
  onDismiss: () => void;
}) {
  const scaleAnim = useRef(new Animated.Value(0.85)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (config.visible) {
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: true,
          tension: 80,
          friction: 8,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(0.85);
      opacityAnim.setValue(0);
    }
  }, [config.visible]);

  if (!config.visible) return null;

  return (
    <Modal transparent visible={config.visible} animationType="none">
      <Animated.View style={[alertStyles.overlay, { opacity: opacityAnim }]}>
        <Animated.View
          style={[alertStyles.card, { transform: [{ scale: scaleAnim }] }]}
        >
          {config.icon && (
            <View
              style={[
                alertStyles.iconWrap,
                { backgroundColor: config.iconBg || "#F0F4FF" },
              ]}
            >
              <Ionicons
                name={config.icon as any}
                size={28}
                color={config.iconColor || Colors.primary}
              />
            </View>
          )}
          <Text style={alertStyles.title}>{config.title}</Text>
          <Text style={alertStyles.message}>{config.message}</Text>
          <View style={alertStyles.actions}>
            {config.actions.map((action, i) => (
              <TouchableOpacity
                key={i}
                style={[
                  alertStyles.actionBtn,
                  action.style === "destructive" &&
                    alertStyles.actionDestructive,
                  action.style === "cancel" && alertStyles.actionCancel,
                  action.style === "default" && alertStyles.actionDefault,
                ]}
                onPress={() => {
                  onDismiss();
                  action.onPress?.();
                }}
              >
                <Text
                  style={[
                    alertStyles.actionText,
                    action.style === "destructive" &&
                      alertStyles.actionTextDestructive,
                    action.style === "cancel" && alertStyles.actionTextCancel,
                    action.style === "default" && alertStyles.actionTextDefault,
                  ]}
                >
                  {action.text}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const alertStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  card: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 28,
    padding: 28,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
    color: "#111",
    marginBottom: 8,
    textAlign: "center",
  },
  message: {
    fontSize: 14,
    color: "#888",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  actions: { flexDirection: "row", gap: 10, width: "100%" },
  actionBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  actionDefault: { backgroundColor: Colors.primary },
  actionDestructive: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1.5,
    borderColor: "#FECACA",
  },
  actionCancel: { backgroundColor: "#F5F5F5" },
  actionText: { fontSize: 14, fontWeight: "700" },
  actionTextDefault: { color: "#fff" },
  actionTextDestructive: { color: "#EF4444" },
  actionTextCancel: { color: "#666" },
});

// ─── Toast ────────────────────────────────────────────────────────────────────

function Toast({
  visible,
  message,
  type,
}: {
  visible: boolean;
  message: string;
  type: "success" | "error";
}) {
  const translateY = useRef(new Animated.Value(-80)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver: true,
          tension: 70,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: -80,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  return (
    <Animated.View
      style={[toastStyles.wrap, { transform: [{ translateY }], opacity }]}
    >
      <View
        style={[
          toastStyles.toast,
          type === "error" ? toastStyles.toastError : toastStyles.toastSuccess,
        ]}
      >
        <Ionicons
          name={type === "success" ? "checkmark-circle" : "alert-circle"}
          size={18}
          color={type === "success" ? "#16a34a" : "#dc2626"}
        />
        <Text
          style={[toastStyles.text, type === "error" && { color: "#dc2626" }]}
        >
          {message}
        </Text>
      </View>
    </Animated.View>
  );
}

const toastStyles = StyleSheet.create({
  wrap: {
    position: "absolute",
    top: 60,
    left: 16,
    right: 16,
    zIndex: 9999,
    alignItems: "center",
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 16,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  toastSuccess: {
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  toastError: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  text: { fontSize: 14, fontWeight: "600", color: "#16a34a" },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const { user, logout, updateUser } = useAuth();
  const router = useRouter();

  // Pure state storage for vacations to bypass backend API
  const params = useLocalSearchParams<{
    openAddress?: string;
    addressRequired?: string;
    returnTo?: string;
  }>();
  const [vacations, setVacations] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [ordersExpanded, setOrdersExpanded] = useState(false);
  const [vacationModal, setVacationModal] = useState(false);
  const [editModal, setEditModal] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectingStart, setSelectingStart] = useState(true);
  const [editingVac, setEditingVac] = useState<{
    id: string;
    field: "start" | "end";
    start: string;
    end: string;
  } | null>(null);
  const [pickedDate, setPickedDate] = useState("");
  const [savingVac, setSavingVac] = useState(false);
  const [editName, setEditName] = useState(user?.name || "");
  const [editPhone, setEditPhone] = useState(user?.phone || "");
  const [addressBook, setAddressBook] = useState<any[]>(() =>
    normalizeAddressBook(user),
  );
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [editAddress, setEditAddress] = useState(
    () => normalizeAddressBook(user)[0] || emptyAddress(),
  );
  const [saving, setSaving] = useState(false);
  const [connectModal, setConnectModal] = useState(false);
  const [connectReferralCode, setConnectReferralCode] = useState("");
  const [connectingGaushala, setConnectingGaushala] = useState(false);
  const isFocused = useIsFocused();

  const [gaushalaInfo, setGaushalaInfo] = useState<any>(
    (user as any)?.gaushala_info || null,
  );
  const [gaushalaInfoModal, setGaushalaInfoModal] = useState(false);

  const [profileImage, setProfileImage] = useState<string | null>(
    (user as any)?.profile_image || null,
  );
  const [uploadingImage, setUploadingImage] = useState(false);

  const [cropVisible, setCropVisible] = useState(false);
  const [rawImageUri, setRawImageUri] = useState<string | null>(null);
  const [rawImageSize, setRawImageSize] = useState<{
    w: number;
    h: number;
  } | null>(null);

  useEffect(() => {
    if (!isFocused || params.openAddress !== "1") return;
    router.replace({
      pathname: "/address-book",
      params: {
        addressRequired: params.addressRequired,
        returnTo: params.returnTo,
      },
    } as any);
  }, [
    isFocused,
    params.openAddress,
    params.addressRequired,
    params.returnTo,
    user?.address,
  ]);

  useEffect(() => {
    if (!isFocused) return;
    const next = normalizeAddressBook(user);
    setAddressBook(next);
  }, [isFocused, user?.address, (user as any)?.addresses]);

  const [alertConfig, setAlertConfig] = useState<AlertConfig>({
    visible: false,
    title: "",
    message: "",
    actions: [],
  });
  const [toast, setToast] = useState({
    visible: false,
    message: "",
    type: "success" as "success" | "error",
  });

  const chevronAnim = useRef(new Animated.Value(0)).current;

  const showAlert = (config: Omit<AlertConfig, "visible">) =>
    setAlertConfig({ ...config, visible: true });
  const hideAlert = () =>
    setAlertConfig((prev) => ({ ...prev, visible: false }));

  const showToast = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    setToast({ visible: true, message, type });
    setTimeout(() => setToast((prev) => ({ ...prev, visible: false })), 2800);
  };

  useEffect(() => {
    if (!isFocused || params.addressRequired !== "1") return;
    showToast(
      "Please add your delivery address before placing the order.",
      "error",
    );
  }, [isFocused, params.addressRequired]);

  useEffect(() => {
    if (!isFocused) return;
    fetchData();
  }, [isFocused]);

  useEffect(() => {
    if (!isFocused) return;
    const adminId = (user as any)?.admin_id;
    if (adminId && !gaushalaInfo) {
      api
        .getAssignedAdmin()
        .then((info) =>
          setGaushalaInfo({
            name: info.business_name || info.name,
            phone: info.phone,
            location:
              info.location ||
              (typeof info.address === "string" ? info.address : undefined),
            image: info.profile_image || null,
          }),
        )
        .catch(() => {});
    }
  }, [isFocused, (user as any)?.admin_id]);

  const fetchData = async () => {
    try {
      const [ordersData, vacationsData] = await Promise.all([
        api.getCustomerOrders(),
        api.getVacations().catch(() => []),
      ]);
      setOrders(ordersData || []);
      setVacations(vacationsData || []);
    } catch (error) {
      console.error("Error fetching profile data:", error);
    }
  };

  const toggleOrders = () => {
    const toValue = ordersExpanded ? 0 : 1;
    setOrdersExpanded(!ordersExpanded);
    Animated.timing(chevronAnim, {
      toValue,
      duration: 250,
      useNativeDriver: true,
    }).start();
  };

  const handleLogout = () => {
    showAlert({
      icon: "log-out-outline",
      iconColor: "#EF4444",
      iconBg: "#FEF2F2",
      title: "Log Out",
      message: "Are you sure you want to log out of your account?",
      actions: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Log Out",
          style: "destructive",
          onPress: async () => {
            await logout();
            router.replace("/");
          },
        },
      ],
    });
  };

  const pickImage = async (fromCamera: boolean) => {
    try {
      const permissionResult = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permissionResult.granted) {
        showToast(
          fromCamera
            ? "Camera permission is required."
            : "Gallery permission is required.",
          "error",
        );
        return;
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: false, // ← custom cropper handles this now
            quality: 1,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: false,
            quality: 1,
          });

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      setRawImageUri(asset.uri);
      setRawImageSize({ w: asset.width, h: asset.height }); // ← add this
      setCropVisible(true);
    } catch (error: any) {
      showToast(error?.message || "Could not open picker", "error");
    }
  };

  const handleCropDone = async (croppedUri: string) => {
    setCropVisible(false);
    setUploadingImage(true);
    setProfileImage(croppedUri);
    try {
      const uploaded = await api.uploadProfileImage(croppedUri);
      updateUser({ profile_image: uploaded.url } as any);
      setProfileImage(uploaded.url);
      showToast("Profile photo updated", "success");
    } catch (error: any) {
      showToast(error?.message || "Could not update photo", "error");
    } finally {
      setUploadingImage(false);
      setRawImageUri(null);
    }
  };

  const handleChangePhoto = () => {
    showAlert({
      icon: "camera-outline",
      iconColor: Colors.primary,
      iconBg: Colors.primary + "10",
      title: "Change Profile Photo",
      message: "Choose a source for your new profile photo.",
      actions: [
        { text: "Camera", style: "default", onPress: () => pickImage(true) },
        { text: "Gallery", style: "default", onPress: () => pickImage(false) },
        { text: "Cancel", style: "cancel" },
      ],
    });
  };

  const handleOpenConnectGaushala = () => {
    setConnectReferralCode("");
    setConnectModal(true);
  };

  const handleConnectGaushala = async () => {
    const code = connectReferralCode.trim().toUpperCase();
    if (!code) {
      showToast("Please enter referral code.", "error");
      return;
    }
    setConnectingGaushala(true);
    try {
      const result = await api.connectGaushala(code);
      if (result.user) {
        updateUser(result.user);
      } else {
        updateUser({
          admin_id: result.admin_id,
          referral_admin_id: result.admin_id,
        } as any);
      }

      setGaushalaInfo({ name: result.admin_name });
      api
        .getAssignedAdmin()
        .then((info) =>
          setGaushalaInfo({
            name: info.business_name || info.name,
            phone: info.phone,
            location:
              info.location ||
              (typeof info.address === "string" ? info.address : undefined),
            image: info.profile_image || null,
          }),
        )
        .catch(() => {});

      setConnectModal(false);
      showToast(`Connected with ${result.admin_name || "Gaushala"}`, "success");
    } catch (error: any) {
      showToast(error?.message || "Could not connect with gaushala", "error");
    } finally {
      setConnectingGaushala(false);
    }
  };

  const handleSaveBasicProfile = async () => {
    if (!editName.trim()) {
      showToast("Please enter your name.", "error");
      return;
    }
    setSaving(true);
    try {
      await api.updateProfile({
        name: editName.trim(),
        phone: editPhone.trim(),
      });
      updateUser({
        name: editName.trim(),
        phone: editPhone.trim(),
      } as any);
      setEditModal(false);
      showToast("Profile updated successfully", "success");
    } catch (error: any) {
      showToast(error?.message || "Could not update profile", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleAddVacation = async () => {
    if (startDate && startDate < tomorrowDate()) {
      showToast("Vacation must start tomorrow or later.", "error");
      return;
    }
    if (!startDate || !endDate) {
      showAlert({
        icon: "calendar-outline",
        iconColor: "#f59e0b",
        iconBg: "#FFF9EC",
        title: "Select Dates",
        message: "Please pick both a start and end date for your vacation.",
        actions: [{ text: "OK", style: "default" }],
      });
      return;
    }
    if (startDate > endDate) {
      showAlert({
        icon: "alert-circle-outline",
        iconColor: "#EF4444",
        iconBg: "#FEF2F2",
        title: "Invalid Range",
        message: "The end date must be after the start date.",
        actions: [{ text: "Got it", style: "default" }],
      });
      return;
    }
    if (startDate < localTomorrow()) {
      showAlert({
        icon: "alert-circle-outline",
        iconColor: "#EF4444",
        iconBg: "#FEF2F2",
        title: "Invalid Start Date",
        message: "Vacation can start from tomorrow onwards.",
        actions: [{ text: "Got it", style: "default" }],
      });
      return;
    }
    try {
      const newVacation = await api.createVacation(startDate, endDate);
      setVacations((prev) => [...prev, newVacation]);
      setVacationModal(false);
      setStartDate("");
      setEndDate("");
      setSelectingStart(true);
      showToast("Vacation saved! Deliveries will be paused.", "success");
    } catch (error: any) {
      showToast(error?.message || "Could not save vacation", "error");
    }
  };

  const localToday = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const localTomorrow = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const showTodayAlert = () =>
    Alert.alert(
      "Not Allowed",
      "Cannot create vacation for today. Vacation starts from the next day.",
    );

  const openVacationEdit = (v: any, field: "start" | "end") => {
    setEditingVac({ id: v.id, field, start: v.start_date, end: v.end_date });
    setPickedDate(field === "start" ? v.start_date : v.end_date);
  };

  const handleSaveVacationEdit = async () => {
    if (!editingVac) return;
    const newStart =
      editingVac.field === "start" ? pickedDate : editingVac.start;
    const newEnd = editingVac.field === "end" ? pickedDate : editingVac.end;
    if ((editingVac.field === "start" && newStart < tomorrowDate()) ||
        (editingVac.field === "end" && newEnd < tomorrowDate())) {
      showToast("Please select tomorrow or a later date.", "error");
      return;
    }

    if (newEnd < newStart) {
      showToast("End date must be on or after start date.", "error");
      return;
    }
    setSavingVac(true);
    try {
      const updated = await api.updateVacation(editingVac.id, newStart, newEnd);
      setVacations((prev) =>
        prev.map((v) =>
          v.id === editingVac.id
            ? {
                ...v,
                start_date: updated.start_date,
                end_date: updated.end_date,
              }
            : v,
        ),
      );
      setEditingVac(null);
      showToast("Vacation updated", "success");
      fetchData();
    } catch (error: any) {
      showToast(error?.message || "Could not update vacation", "error");
    } finally {
      setSavingVac(false);
    }
  };

  const handleDeleteVacation = (id: string) => {
    showAlert({
      icon: "trash-outline",
      iconColor: "#EF4444",
      iconBg: "#FEF2F2",
      title: "Remove Vacation",
      message:
        "This vacation period will be deleted and deliveries will resume.",
      actions: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await api.deleteVacation(id);
              setVacations((prev) => prev.filter((v) => v.id !== id));
              showToast("Vacation removed");
            } catch (error: any) {
              showToast(error?.message || "Could not remove vacation", "error");
            }
          },
        },
      ],
    });
  };

  const openNewAddress = () => {
    const next = {
      ...emptyAddress(),
      is_default: addressBook.length === 0,
    };
    setEditingAddressId(null);
    setEditAddress(next);
    setEditModal(true);
  };

  const openEditAddress = (address: any) => {
    setEditingAddressId(address.id);
    setEditAddress(address);
    setEditModal(true);
  };

  const handleDeleteAddress = (address: any) => {
    showAlert({
      icon: "trash-outline",
      iconColor: "#EF4444",
      iconBg: "#FEF2F2",
      title: "Delete Address",
      message: "Remove this saved delivery address?",
      actions: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const remaining = addressBook.filter(
              (item) => item.id !== address.id,
            );
            if (
              remaining.length &&
              !remaining.some((item) => item.is_default)
            ) {
              remaining[0].is_default = true;
            }
            const defaultAddress =
              remaining.find((item) => item.is_default) || remaining[0] || null;
            setSaving(true);
            try {
              await api.updateProfile({
                name: editName,
                phone: editPhone,
                address: defaultAddress,
                addresses: remaining,
              });
              setAddressBook(remaining);
              updateUser({
                name: editName,
                phone: editPhone,
                address: defaultAddress,
                addresses: remaining,
              } as any);
              showToast("Address removed", "success");
            } catch (error: any) {
              showToast(error.message || "Could not remove address", "error");
            } finally {
              setSaving(false);
            }
          },
        },
      ],
    });
  };

  const handleSaveProfile = async () => {
    const normalizedAddress = {
      id: editAddress.id || `addr_${Date.now()}`,
      label: editAddress.label || "home",
      is_default: editAddress.is_default ?? true,
      tower: editAddress.tower?.trim() || "",
      flat: editAddress.flat?.trim() || "",
      floor: editAddress.floor?.trim() || "",
      area: editAddress.area?.trim() || "",
      city: editAddress.city?.trim() || "",
      pincode: editAddress.pincode?.trim() || "",
      landmark: editAddress.landmark?.trim() || "",
    };

    if (!hasCompleteDeliveryAddress(normalizedAddress)) {
      showToast(
        "Flat, building/area, city and pincode are required for delivery.",
        "error",
      );
      return;
    }

    setSaving(true);
    try {
      const nextBook = editingAddressId
        ? addressBook.map((address) =>
            address.id === editingAddressId
              ? { ...address, ...normalizedAddress }
              : address,
          )
        : [...addressBook, normalizedAddress];
      const normalizedBook = nextBook.map((address) => ({
        ...address,
        is_default: normalizedAddress.is_default
          ? address.id === normalizedAddress.id
          : address.is_default,
      }));
      if (!normalizedBook.some((address) => address.is_default)) {
        normalizedBook[normalizedBook.length - 1].is_default = true;
      }
      const defaultAddress =
        normalizedBook.find((address) => address.is_default) ||
        normalizedBook[normalizedBook.length - 1];

      await api.updateProfile({
        name: editName,
        phone: editPhone,
        address: defaultAddress,
        addresses: normalizedBook,
      });
      setAddressBook(normalizedBook);
      setEditAddress(defaultAddress);
      setEditingAddressId(defaultAddress.id);
      updateUser({
        name: editName,
        phone: editPhone,
        address: defaultAddress,
        addresses: normalizedBook,
      } as any);
      setEditModal(false);
      showToast("Address saved successfully", "success");
      if (params.returnTo === "catalog") {
        router.replace("/(customer)/catalog");
      }
    } catch (error: any) {
      showToast(error.message || "Failed to update profile", "error");
    } finally {
      setSaving(false);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const getMarkedDates = () => {
    const marks: any = {};
    if (startDate)
      marks[startDate] = {
        selected: true,
        startingDay: true,
        color: Colors.primary,
      };
    if (endDate)
      marks[endDate] = {
        selected: true,
        endingDay: true,
        color: Colors.primary,
      };
    if (startDate && endDate) {
      let current = new Date(startDate);
      const end = new Date(endDate);
      while (current <= end) {
        const dateStr = current.toISOString().split("T")[0];
        marks[dateStr] = {
          ...marks[dateStr],
          selected: true,
          color: Colors.primary,
          textColor: "#fff",
        };
        current.setDate(current.getDate() + 1);
      }
      marks[startDate] = { ...marks[startDate], startingDay: true };
      marks[endDate] = { ...marks[endDate], endingDay: true };
    }
    return marks;
  };

  const statusConfig = (status: string) => {
    switch (status) {
      case "delivered":
        return {
          color: "#16a34a",
          bg: "#F0FDF4",
          border: "#BBF7D0",
          label: "Delivered",
          icon: "checkmark-circle",
        };
      case "out_for_delivery":
        return {
          color: "#d97706",
          bg: "#FFFBEB",
          border: "#FDE68A",
          label: "Out for Delivery",
          icon: "bicycle",
        };
      case "assigned":
        return {
          color: "#2563EB",
          bg: "#EFF6FF",
          border: "#BFDBFE",
          label: "Rider Assigned",
          icon: "bicycle-outline",
        };
      case "cancelled":
        return {
          color: "#dc2626",
          bg: "#FEF2F2",
          border: "#FECACA",
          label: "Cancelled",
          icon: "close-circle",
        };
      case "skipped":
        return {
          color: "#9CA3AF",
          bg: "#F3F4F6",
          border: "#E5E7EB",
          label: "Skipped",
          icon: "play-skip-forward-outline",
        };
      default:
        return {
          color: "#6366f1",
          bg: "#EEF2FF",
          border: "#C7D2FE",
          label: status?.replace(/_/g, " ") || "Pending",
          icon: "time",
        };
    }
  };

  const visibleOrders = ordersExpanded ? orders : orders.slice(0, 3);
  const chevronRotate = chevronAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScreenBackground />
      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
      />
      <CustomAlert config={alertConfig} onDismiss={hideAlert} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        {/* ── Hero ── */}
        <View style={styles.hero}>
          <HeroMilkBackground />
          <TouchableOpacity
            style={styles.avatarRing}
            activeOpacity={0.85}
            onPress={handleChangePhoto}
            disabled={uploadingImage}
          >
            <View style={styles.avatarClip}>
              {profileImage ? (
                <Image
                  key={profileImage}
                  source={{ uri: profileImage }}
                  style={styles.avatarImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {user?.name?.charAt(0).toUpperCase() || "U"}
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.cameraBadge}>
              <Ionicons
                name={uploadingImage ? "hourglass-outline" : "camera"}
                size={10}
                color="#fff"
              />
            </View>
          </TouchableOpacity>

          <View style={styles.heroInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.userName} numberOfLines={1}>
                {user?.name}
              </Text>
              <TouchableOpacity
                style={styles.editBtn}
                activeOpacity={0.85}
                onPress={() => router.push("/(customer)/edit-profile" as any)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name="create-outline"
                  size={16}
                  color={Colors.primary}
                />
              </TouchableOpacity>
            </View>
            <Text style={styles.userEmail} numberOfLines={1}>
              {user?.email}
            </Text>
            {!!user?.phone && (
              <View style={styles.phoneRow}>
                <Ionicons
                  name="call-outline"
                  size={11}
                  color={Colors.primary}
                />
                <Text style={styles.phoneText}>{user.phone}</Text>
              </View>
            )}
          </View>
        </View>
        {/* ── Vacation Mode (Card visual design untouched) ── */}
        <TouchableOpacity
          style={styles.card}
          accessibilityRole="button"
          onPress={() => router.push("/(customer)/gaumali-history" as any)}
          activeOpacity={0.85}
        >
          <View style={[styles.cardHeader, { marginBottom: 0 }]}>
            <View style={[styles.cardIconBox, { backgroundColor: "#EAF5EC" }]}>
              <Ionicons
                name="calendar-outline"
                size={20}
                color={Colors.primary}
              />
            </View>
            <Text style={[styles.cardTitle, { flex: 1 }]}>
              Gaumali Booking History
            </Text>
            <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.card}
          accessibilityRole="button"
          onPress={() => router.push("/(customer)/wallet" as any)}
          activeOpacity={0.85}
        >
          <View style={[styles.cardHeader, { marginBottom: 0 }]}>
            <View style={[styles.cardIconBox, { backgroundColor: "#FFF4E6" }]}>
              <Ionicons
                name="wallet-outline"
                size={20}
                color={Colors.primary}
              />
            </View>
            <Text style={[styles.cardTitle, { flex: 1 }]}>My Wallet</Text>
            <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.card}
          accessibilityRole="button"
          onPress={() => router.push("/(customer)/wishlist" as any)}
          activeOpacity={0.85}
        >
          <View style={[styles.cardHeader, { marginBottom: 0 }]}>
            <View style={[styles.cardIconBox, { backgroundColor: "#FFF4E6" }]}>
              <Ionicons name="heart-outline" size={20} color={Colors.primary} />
            </View>
            <Text style={[styles.cardTitle, { flex: 1 }]}>Favourites</Text>
            <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
          </View>
        </TouchableOpacity>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={[styles.cardIconBox, { backgroundColor: "#FFF4E6" }]}>
              <Ionicons name="airplane" size={17} color="#f59e0b" />
            </View>
            <Text style={styles.cardTitle}>Vacation Mode</Text>
            <TouchableOpacity
              style={styles.addIconBtn}
              onPress={() => {
                setStartDate("");
                setEndDate("");
                setSelectingStart(true);
                setVacationModal(true);
              }}
            >
              <Ionicons name="add" size={17} color={Colors.primary} />
            </TouchableOpacity>
          </View>
          <Text style={styles.hintText}>
            Deliveries are automatically skipped on these dates.
          </Text>
          {vacations.length > 0 ? (
            <View style={styles.vacationList}>
              {vacations.map((v) => {
                const started = v.start_date <= localToday();
                return (
                  <View key={v.id} style={styles.vacationCard}>
                    <View style={styles.vacBoxRow}>
                      <TouchableOpacity
                        style={[styles.vacBox, started && styles.vacBoxLocked]}
                        activeOpacity={0.8}
                        disabled={started}
                        onPress={() => openVacationEdit(v, "start")}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.vacBoxLabel}>FROM</Text>
                          <Text style={styles.vacBoxValue}>
                            {formatDate(v.start_date)}
                          </Text>
                        </View>
                        {!started && (
                          <Ionicons
                            name="create-outline"
                            size={16}
                            color={Colors.primary}
                          />
                        )}
                      </TouchableOpacity>

                      <Ionicons
                        name="arrow-forward"
                        size={14}
                        color="#d97706"
                      />

                      <TouchableOpacity
                        style={styles.vacBox}
                        activeOpacity={0.8}
                        onPress={() => openVacationEdit(v, "end")}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.vacBoxLabel}>TO</Text>
                          <Text style={styles.vacBoxValue}>
                            {formatDate(v.end_date)}
                          </Text>
                        </View>
                        <Ionicons
                          name="create-outline"
                          size={16}
                          color={Colors.primary}
                        />
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.vacationDeleteBtn}
                        onPress={() => handleDeleteVacation(v.id)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={16}
                          color="#ef4444"
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={22} color="#d1d5db" />
              <Text style={styles.emptyText}>No vacations scheduled</Text>
            </View>
          )}
        </View>

        {/* ── Recent Orders ── */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={[styles.cardIconBox, { backgroundColor: "#F0FDF4" }]}>
              <Ionicons name="receipt" size={17} color="#22c55e" />
            </View>
            <Text style={styles.cardTitle}>Orders</Text>
            {orders && orders.length > 3 && (
              <TouchableOpacity style={styles.expandBtn} onPress={toggleOrders}>
                <Text style={styles.expandBtnText}>
                  {ordersExpanded ? "Show less" : `+${orders.length - 3} more`}
                </Text>
                <Animated.View
                  style={{ transform: [{ rotate: chevronRotate }] }}
                >
                  <Ionicons
                    name="chevron-down"
                    size={14}
                    color={Colors.primary}
                  />
                </Animated.View>
              </TouchableOpacity>
            )}
          </View>

          {orders && orders.length > 0 ? (
            <>
              {visibleOrders.map((order, i) => {
                const sc = statusConfig(order.status);
                const productName =
                  order.product_name ||
                  order.product?.name ||
                  (order.items?.length > 0
                    ? order.items[0]?.name ||
                      `Order #${String(order.id).slice(-4)}`
                    : `Order #${String(order.id).slice(-4)}`);
                return (
                  <View
                    key={order.id}
                    style={[
                      styles.orderRow,
                      i < visibleOrders.length - 1 && styles.orderRowBorder,
                    ]}
                  >
                    <View style={styles.orderLeft}>
                      <View
                        style={[
                          styles.orderIconBox,
                          { backgroundColor: sc.bg },
                        ]}
                      >
                        <Ionicons
                          name={sc.icon as any}
                          size={16}
                          color={sc.color}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.orderName} numberOfLines={1}>
                          {productName}
                        </Text>
                        <Text style={styles.orderDate}>
                          {formatDate(order.delivery_date || order.created_at)}
                        </Text>
                        <Text style={styles.orderItems}>
                          {order.items?.length || 0} item
                          {(order.items?.length || 0) !== 1 ? "s" : ""}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.orderRight}>
                      <View
                        style={[
                          styles.statusPill,
                          { backgroundColor: sc.bg, borderColor: sc.border },
                        ]}
                      >
                        <Text style={[styles.statusText, { color: sc.color }]}>
                          {sc.label}
                        </Text>
                      </View>
                      <Text style={styles.orderAmt}>
                        ₹{order.total_amount?.toFixed(2) ?? "0.00"}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </>
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="bag-outline" size={22} color="#d1d5db" />
              <Text style={styles.emptyText}>No orders yet</Text>
            </View>
          )}
        </View>

        {/* ── Connect with Gaushala ── */}
        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.88}
          accessibilityRole="button"
          onPress={() => router.push("/(customer)/returns" as any)}
        >
          <View style={[styles.cardHeader, { marginBottom: 0 }]}>
            <View style={[styles.cardIconBox, { backgroundColor: "#FFF4E6" }]}>
              <Ionicons
                name="swap-horizontal-outline"
                size={19}
                color={Colors.primary}
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.cardTitle, { flex: 0 }]}>
                Returns & Exchanges
              </Text>
              <Text
                style={{
                  color: "#888",
                  fontSize: 12,
                  lineHeight: 18,
                  marginTop: 4,
                }}
              >
                Bottle returns, product requests & pickups
              </Text>
            </View>
            <View style={styles.addIconBtn}>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={Colors.primary}
              />
            </View>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.card,
            styles.connectCard,
            (user as any)?.admin_id && styles.connectCardLinked,
          ]}
          activeOpacity={0.88}
          onPress={
            (user as any)?.admin_id ? undefined : handleOpenConnectGaushala
          }
        >
          <View style={styles.cardHeader}>
            <View
              style={[
                styles.cardIconBox,
                { backgroundColor: "#ECFDF5", overflow: "hidden" },
              ]}
            >
              {(user as any)?.admin_id && gaushalaInfo?.image ? (
                <Image
                  source={{ uri: gaushalaInfo.image }}
                  style={{ width: 36, height: 36 }}
                  resizeMode="cover"
                />
              ) : (
                <Ionicons name="business-outline" size={17} color="#16a34a" />
              )}
            </View>
            {!(user as any)?.admin_id && (
              <Text style={styles.cardTitle}>Connect with Gaushala</Text>
            )}

            {(user as any)?.admin_id && (
              <TouchableOpacity
                style={styles.infoIconBtn}
                onPress={() => setGaushalaInfoModal(true)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name="information-circle-outline"
                  size={20}
                  color="#16a34a"
                />
              </TouchableOpacity>
            )}

            <View
              style={[
                styles.connectionBadge,
                (user as any)?.admin_id && styles.connectionBadgeActive,
              ]}
            >
              <Text
                style={[
                  styles.connectionBadgeText,
                  (user as any)?.admin_id && styles.connectionBadgeTextActive,
                ]}
              >
                {(user as any)?.admin_id ? "Connected" : "Referral"}
              </Text>
            </View>
          </View>

          {(user as any)?.admin_id ? (
            <>
              <Text style={styles.connectText}>
                Connected with {gaushalaInfo?.name || "your nearby gaushala"}.
              </Text>
              {gaushalaInfo?.location && (
                <View style={styles.gaushalaMetaRow}>
                  <Ionicons name="location-outline" size={13} color="#64748B" />
                  <Text style={styles.gaushalaMetaText} numberOfLines={1}>
                    {gaushalaInfo.location}
                  </Text>
                </View>
              )}
            </>
          ) : (
            <>
              <Text style={styles.connectText}>
                Not connected to any gaushala. Enter a referral code to see
                nearby products, content and services.
              </Text>
              <View style={styles.connectActionRow}>
                <Text style={styles.connectActionText}>
                  Tap to enter referral code
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={Colors.primary}
                />
              </View>
            </>
          )}
        </TouchableOpacity>

        {/* ── Version ── */}
        <View style={styles.versionStrip}>
          <MaterialCommunityIcons name="cow" size={14} color="#4CAF50" />
          <Text style={[styles.versionTxt, { color: "#4CAF50" }]}>
            GauSatva Version-{APP_VERSION}
          </Text>
        </View>

        {/* ── Logout ── */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <View style={styles.logoutIcon}>
            <Ionicons name="log-out-outline" size={18} color="#ef4444" />
          </View>
          <Text style={styles.logoutText}>Log Out</Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color="#fca5a5"
            style={{ marginLeft: "auto" }}
          />
        </TouchableOpacity>
        <SupportLink role="customer" />
        <FaqLink role="customer" />
      </ScrollView>

      {/* ── Edit Vacation Date Modal ── */}
      <Modal visible={!!editingVac} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.dragHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingVac?.field === "start"
                  ? "Edit Start Date"
                  : "Edit End Date"}
              </Text>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setEditingVac(null)}
              >
                <Ionicons name="close" size={15} color="#666" />
              </TouchableOpacity>
            </View>
            {editingVac && (
              <Calendar
                current={pickedDate}
                minDate={
                  editingVac.field === "start"
                    ? tomorrowDate()
                    : editingVac.start > tomorrowDate()
                      ? editingVac.start
                      : tomorrowDate()
                }
                markedDates={{
                  [pickedDate]: {
                    selected: true,
                    selectedColor: Colors.primary,
                  },
                }}
                onDayPress={(day: any) => { if (day.dateString >= tomorrowDate()) setPickedDate(day.dateString); }}
                theme={{
                  todayTextColor: Colors.primary,
                  selectedDayBackgroundColor: Colors.primary,
                  arrowColor: Colors.primary,
                  textDayFontWeight: "600",
                  textMonthFontWeight: "800",
                }}
              />
            )}
            <Button
              title={savingVac ? "Saving…" : "Save"}
              onPress={handleSaveVacationEdit}
              loading={savingVac}
              style={{ marginTop: 16 }}
            />
          </View>
        </View>
      </Modal>

      {/* ── Vacation Modal ── */}
      <Modal visible={vacationModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.dragHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Vacation</Text>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setVacationModal(false)}
              >
                <Ionicons name="close" size={15} color="#666" />
              </TouchableOpacity>
            </View>
            <View style={styles.dateTabs}>
              <TouchableOpacity
                style={[styles.dateTab, selectingStart && styles.dateTabActive]}
                onPress={() => setSelectingStart(true)}
              >
                <Text style={styles.dateTabLabel}>FROM</Text>
                <Text
                  style={[
                    styles.dateTabValue,
                    selectingStart && styles.dateTabValueActive,
                  ]}
                >
                  {startDate || "—"}
                </Text>
              </TouchableOpacity>
              <View style={styles.dateArrow}>
                <Ionicons name="arrow-forward" size={14} color="#ccc" />
              </View>
              <TouchableOpacity
                style={[
                  styles.dateTab,
                  !selectingStart && styles.dateTabActive,
                ]}
                onPress={() => setSelectingStart(false)}
              >
                <Text style={styles.dateTabLabel}>TO</Text>
                <Text
                  style={[
                    styles.dateTabValue,
                    !selectingStart && styles.dateTabValueActive,
                  ]}
                >
                  {endDate || "—"}
                </Text>
              </TouchableOpacity>
            </View>
            <Calendar
              minDate={!selectingStart && startDate > tomorrowDate() ? startDate : tomorrowDate()}
              markedDates={getMarkedDates()}
              markingType="period"
              onDayPress={(day: any) => {
                if (day.dateString < tomorrowDate()) return;
                if (selectingStart) {
                  setStartDate(day.dateString);
                  if (endDate && endDate < day.dateString) setEndDate("");
                  setSelectingStart(false);
                } else {
                  setEndDate(day.dateString);
                }
              }}
              theme={{
                todayTextColor: "#d9e1e8",
                selectedDayBackgroundColor: Colors.primary,
                arrowColor: Colors.primary,
                textDayFontWeight: "600",
                textMonthFontWeight: "800",
              }}
            />
            <Button
              title="Save Vacation"
              onPress={handleAddVacation}
              style={{ marginTop: 16 }}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={connectModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.dragHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Connect with Gaushala</Text>
              <TouchableOpacity
                onPress={() => setConnectModal(false)}
                disabled={connectingGaushala}
              >
                <Ionicons name="close" size={22} color="#6B7280" />
              </TouchableOpacity>
            </View>
            <View style={styles.modalBody}>
              <View style={styles.connectModalIcon}>
                {gaushalaInfo?.image ? (
                  <Image
                    source={{ uri: gaushalaInfo.image }}
                    style={{ width: 58, height: 58, borderRadius: 18 }}
                    resizeMode="cover"
                  />
                ) : (
                  <Ionicons name="business" size={26} color="#16a34a" />
                )}
              </View>
              <Text style={styles.connectModalText}>
                Enter the referral code shared by your nearby gaushala.
              </Text>
              <Input
                label="Referral Code"
                placeholder="Example: RAM347"
                value={connectReferralCode}
                onChangeText={(text) =>
                  setConnectReferralCode(text.toUpperCase())
                }
                autoCapitalize="characters"
              />
              <Button
                title={
                  connectingGaushala ? "Connecting..." : "Connect Gaushala"
                }
                onPress={handleConnectGaushala}
                loading={connectingGaushala}
                disabled={connectingGaushala}
                style={{ marginTop: 8 }}
              />
            </View>
          </View>
        </View>
      </Modal>
      <Modal visible={gaushalaInfoModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.dragHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Gaushala Details</Text>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setGaushalaInfoModal(false)}
              >
                <Ionicons name="close" size={15} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.connectModalIcon}>
              <Ionicons name="business" size={26} color="#16a34a" />
            </View>

            <View style={{ gap: 14 }}>
              <View style={styles.gaushalaDetailRow}>
                <Ionicons
                  name="business-outline"
                  size={18}
                  color={Colors.primary}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.gaushalaDetailLabel}>
                    Farm / Gaushala Name
                  </Text>
                  <Text style={styles.gaushalaDetailValue}>
                    {gaushalaInfo?.name || "—"}
                  </Text>
                </View>
              </View>

              <View style={styles.gaushalaDetailRow}>
                <Ionicons
                  name="call-outline"
                  size={18}
                  color={Colors.primary}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.gaushalaDetailLabel}>Contact Number</Text>
                  <Text style={styles.gaushalaDetailValue}>
                    {gaushalaInfo?.phone || "—"}
                  </Text>
                </View>
              </View>

              <View style={styles.gaushalaDetailRow}>
                <Ionicons
                  name="location-outline"
                  size={18}
                  color={Colors.primary}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.gaushalaDetailLabel}>Location</Text>
                  <Text style={styles.gaushalaDetailValue}>
                    {gaushalaInfo?.location || "—"}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </View>
      </Modal>
      {/* ── Edit Profile Modal ── */}
      <Modal visible={editModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.dragHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setEditModal(false)}
              >
                <Ionicons name="close" size={15} color="#666" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {params.addressRequired === "1" && (
                <View style={styles.addressRequiredBanner}>
                  <View style={styles.addressRequiredIcon}>
                    <Ionicons name="location" size={18} color="#dc2626" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.addressRequiredTitle}>
                      Delivery address required
                    </Text>
                    <Text style={styles.addressRequiredText}>
                      Add your address to continue placing the order.
                    </Text>
                  </View>
                </View>
              )}
              <Input
                label="Name"
                value={editName}
                onChangeText={setEditName}
                placeholder="Your name"
              />
              <Input
                label="Phone"
                value={editPhone}
                onChangeText={setEditPhone}
                placeholder="Phone number"
                keyboardType="phone-pad"
              />
              <Button
                title="Save Changes"
                onPress={handleSaveBasicProfile}
                loading={saving}
                style={{ marginTop: 8, marginBottom: 20 }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
      <CropModal
        visible={cropVisible}
        imageUri={rawImageUri}
        imageSize={rawImageSize}
        onCancel={() => {
          setCropVisible(false);
          setRawImageUri(null);
          setRawImageSize(null);
        }}
        onDone={handleCropDone}
      />
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAF7F3" },

  // Hero
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#FFF9F5",
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 14,
    padding: 16,
    borderRadius: 22,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cover: {
    height: 110,
    marginHorizontal: 12,
    marginTop: 8,
    borderRadius: 16,
    backgroundColor: Colors.primary + "20",
  },
  avatarRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2,
    borderColor: Colors.primary + "35",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarClip: {
    width: 64,
    height: 64,
    borderRadius: 32,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Colors.primary,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: { fontSize: 24, fontWeight: "800", color: "#fff" },
  avatarImage: { width: 64, height: 64, borderRadius: 32 },
  cameraBadge: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.primary,
    borderWidth: 2,
    borderColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
  },
  heroInfo: { flex: 1, gap: 3 },
  userName: {
    flex: 1,
    fontSize: 18,
    fontWeight: "800",
    color: "#111",
    letterSpacing: -0.3,
  },
  userEmail: { fontSize: 12, color: "#6B7280", fontWeight: "500" },
  phoneText: { fontSize: 12, color: Colors.primary, fontWeight: "700" },
  editBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Colors.primary + "14",
    justifyContent: "center",
    alignItems: "center",
  },
  editBtnText: { fontSize: 14, fontWeight: "700", color: "#fff" },
  // Cards
  card: {
    backgroundColor: "#fff",
    borderRadius: 22,
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 18,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  cardIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  phoneRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  cardTitle: { fontSize: 15, fontWeight: "700", color: "#111", flex: 1 },
  addIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.primary + "14",
    justifyContent: "center",
    alignItems: "center",
  },
  connectCard: {
    borderWidth: 1,
    borderColor: "#BBF7D0",
    backgroundColor: "#FCFFFD",
  },
  connectCardLinked: {
    borderColor: Colors.primary + "24",
    backgroundColor: "#F8FBF7",
  },
  connectionBadge: {
    borderRadius: 999,
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  connectionBadgeActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  connectionBadgeText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#16a34a",
  },
  connectionBadgeTextActive: { color: "#fff" },
  connectText: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "600",
    lineHeight: 19,
  },
  connectActionRow: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  connectActionText: {
    fontSize: 12,
    fontWeight: "900",
    color: Colors.primary,
  },

  // Address
  addressGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  addressList: { gap: 10 },
  savedAddressCard: {
    backgroundColor: "#F8FBF7",
    borderWidth: 1,
    borderColor: Colors.primary + "22",
    borderRadius: 16,
    padding: 14,
  },
  addressTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  addressTypeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#fff",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: Colors.primary + "20",
  },
  addressTypeText: { fontSize: 10, fontWeight: "900", color: Colors.primary },
  defaultBadge: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  defaultBadgeText: { fontSize: 10, fontWeight: "900", color: "#fff" },
  addressActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  addressDeleteBtn: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    alignItems: "center",
    justifyContent: "center",
  },
  savedAddressText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
    lineHeight: 20,
  },
  savedAddressAction: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: "800",
    color: Colors.primary,
  },
  addressPill: {
    flex: 1,
    minWidth: 90,
    backgroundColor: "#F8F8FA",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  addressPillLabel: {
    fontSize: 10,
    color: "#aaa",
    fontWeight: "600",
    textTransform: "uppercase",
    marginBottom: 3,
  },
  addressPillValue: { fontSize: 14, fontWeight: "700", color: "#111" },
  emptyAddress: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  emptyAddressText: { fontSize: 14, color: Colors.primary, fontWeight: "600" },
  addressTypeRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  addressTypeChip: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.primary + "22",
    backgroundColor: Colors.primary + "08",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  addressTypeChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  addressTypeChipText: {
    fontSize: 12,
    fontWeight: "900",
    color: Colors.primary,
  },
  addressTypeChipTextActive: { color: "#fff" },
  defaultAddressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F8F8FA",
    borderRadius: 14,
    padding: 12,
    marginTop: 4,
    marginBottom: 8,
  },
  defaultCheck: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  defaultCheckActive: { backgroundColor: Colors.primary },
  defaultAddressText: { fontSize: 13, fontWeight: "800", color: "#111827" },

  // Vacation
  hintText: { fontSize: 12, color: "#bbb", marginBottom: 12, marginTop: -6 },
  vacationList: { gap: 8 },
  vacationChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: "#FFFBEB",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FDE68A",
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  vacationChipText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#92400e",
  },
  vacationDeleteBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#FEF3C7",
    justifyContent: "center",
    alignItems: "center",
  },
  emptyState: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  emptyText: { fontSize: 13, color: "#d1d5db", fontStyle: "italic" },

  // Orders
  expandBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary + "12",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  expandBtnText: { fontSize: 12, fontWeight: "700", color: Colors.primary },
  orderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 13,
  },
  orderRowBorder: { borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  orderLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  orderIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  orderName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111",
    marginBottom: 1,
  },
  orderDate: { fontSize: 12, color: "#aaa", marginBottom: 1 },
  orderItems: { fontSize: 11, color: "#bbb" },
  orderRight: { alignItems: "flex-end", gap: 5 },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusText: { fontSize: 10, fontWeight: "700", textTransform: "capitalize" },
  orderAmt: { fontSize: 14, fontWeight: "800", color: "#111" },
  // Version
  versionStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    marginBottom: 4,
  },
  versionTxt: { fontSize: 12, fontWeight: "600" },
  // Logout
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 4,
    padding: 16,
    backgroundColor: "#FEF2F2",
    borderRadius: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  logoutIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#FEE2E2",
    justifyContent: "center",
    alignItems: "center",
  },
  logoutText: { fontSize: 15, fontWeight: "700", color: "#ef4444" },
  deleteAccountBtn: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 10,
    padding: 16,
    backgroundColor: "#FFF7F7",
    borderRadius: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  deleteAccountText: { fontSize: 15, fontWeight: "800", color: "#dc2626" },
  deleteAccountHelp: {
    fontSize: 14,
    color: "#6B7280",
    lineHeight: 20,
    marginBottom: 14,
  },

  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    padding: 24,
    paddingBottom: 36,
    maxHeight: "93%",
  },
  modalBody: { paddingBottom: 4 },
  dragHandle: {
    width: 36,
    height: 4,
    backgroundColor: "#E5E7EB",
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  modalTitle: { fontSize: 20, fontWeight: "800", color: "#111" },
  connectModalIcon: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 12,
    overflow: "hidden",
  },
  connectModalText: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 18,
    fontWeight: "600",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
  },
  dateTabs: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  dateArrow: { paddingHorizontal: 2 },
  dateTab: {
    flex: 1,
    backgroundColor: "#F8F8FA",
    borderRadius: 14,
    padding: 13,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  dateTabActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + "08",
  },
  dateTabLabel: {
    fontSize: 10,
    color: "#bbb",
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  dateTabValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111",
    marginTop: 4,
  },
  dateTabValueActive: { color: Colors.primary },
  addressSectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#999",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginTop: 12,
    marginBottom: 8,
  },
  profileDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginTop: 8,
    marginBottom: 4,
  },
  addressRequiredBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    marginBottom: 16,
  },
  addressRequiredIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
  },
  addressRequiredTitle: { fontSize: 13, fontWeight: "900", color: "#991B1B" },
  addressRequiredText: { fontSize: 11.5, color: "#B91C1C", marginTop: 2 },
  infoIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  gaushalaMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 8,
  },
  gaushalaMetaText: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600",
    flex: 1,
  },
  gaushalaDetailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: "#F8FBF7",
    borderRadius: 14,
    padding: 12,
  },
  gaushalaDetailLabel: {
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "700",
    textTransform: "uppercase",
    marginBottom: 3,
  },
  gaushalaDetailValue: {
    fontSize: 14,
    color: "#111827",
    fontWeight: "700",
  },
  vacationCard: {
    backgroundColor: "#FFFBEB",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#FDE68A",
    padding: 10,
  },
  vacBoxRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  vacBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#fff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#FDE68A",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  vacBoxLocked: {
    backgroundColor: "#F9FAFB",
    borderColor: "#E5E7EB",
    opacity: 0.7,
  },
  vacBoxLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: "#b45309",
    letterSpacing: 0.5,
  },
  vacBoxValue: {
    fontSize: 12,
    fontWeight: "700",
    color: "#92400e",
    marginTop: 2,
  },
});
