"use client";

import { useId } from "react";

export type FoodVisualKey =
  | "biryani"
  | "north-indian"
  | "south-indian"
  | "chinese"
  | "desserts"
  | "chaat"
  | "healthy"
  | "seafood"
  | "beverages"
  | "default";

export const CATEGORY_PILLS: Array<{
  id: string;
  label: string;
  subtitle: string;
  visual: FoodVisualKey;
  cuisine?: string;
  query?: string;
}> = [
  { id: "biryani", label: "Biryani", subtitle: "Dum & fragrant", visual: "biryani", cuisine: "Biryani" },
  { id: "north-indian", label: "North Indian", subtitle: "Rich curries", visual: "north-indian", cuisine: "North Indian" },
  { id: "south-indian", label: "South Indian", subtitle: "Crisp & light", visual: "south-indian", cuisine: "South Indian" },
  { id: "chinese", label: "Chinese", subtitle: "Wok tossed", visual: "chinese", cuisine: "Chinese" },
  { id: "desserts", label: "Desserts", subtitle: "Sweet treats", visual: "desserts", cuisine: "Desserts" },
  { id: "chaat", label: "Chaat", subtitle: "Tangy street", visual: "chaat", cuisine: "Street Food" },
  { id: "healthy", label: "Healthy", subtitle: "Clean bowls", visual: "healthy", cuisine: "Healthy" },
  { id: "seafood", label: "Seafood", subtitle: "Coastal spice", visual: "seafood", cuisine: "Seafood" },
  { id: "beverages", label: "Beverages", subtitle: "Chai & lassi", visual: "beverages", query: "lassi" },
];

export function resolveFoodVisual(
  cuisine?: string,
  name?: string,
  categories?: string[],
): FoodVisualKey {
  const haystack = `${cuisine ?? ""} ${name ?? ""} ${(categories ?? []).join(" ")}`.toLowerCase();

  if (/\b(chai|tea|coffee|lassi|juice|shake|beverage|drink|smoothie|buttermilk|cooler)\b/.test(haystack)) {
    return "beverages";
  }
  if (/\b(biryani|pulao|dum)\b/.test(haystack)) return "biryani";
  if (/\b(brownie|gulab jamun|rasmalai|custard|chikki|kheer|halwa|laddu|jalebi|kulfi|payasam|cake|dessert|sweet|pastry)\b/.test(haystack)) {
    return "desserts";
  }
  if (/\b(dosa|idli|vada|upma|uttapam|south indian|sambar|rasam|pongal|appam)\b/.test(haystack)) {
    return "south-indian";
  }
  if (/\b(noodles|hakka|manchurian|chilli|kung pao|schezwan|chinese|fried rice|momos|dim sum|spring roll)\b/.test(haystack)) {
    return "chinese";
  }
  if (/\b(chaat|pani puri|bhel|dabeli|pav bhaji|vada pav|samosa|kathi roll|street food|tikki|sev puri)\b/.test(haystack)) {
    return "chaat";
  }
  if (/\b(prawn|fish|crab|seafood|coastal|calamari|salmon)\b/.test(haystack)) {
    return "seafood";
  }
  if (/\b(salad|khichdi|sprouts|quinoa|healthy|bowl|oats|grilled)\b/.test(haystack)) {
    return "healthy";
  }
  if (/\b(north indian|paneer|paratha|chole|bhature|dal makhani|butter chicken|rogan josh|naan|tikka|korma|kadai|curry|masala)\b/.test(haystack)) {
    return "north-indian";
  }
  return "default";
}

const VISUAL_THEMES: Record<
  FoodVisualKey,
  { from: string; mid: string; to: string; accent: string; ring: string; tag: string; tableTint: string }
> = {
  biryani: {
    from: "#FFFBEB",
    mid: "#FDE68A",
    to: "#F59E0B",
    accent: "#9A3412",
    ring: "#EA580C",
    tag: "Royal Dum",
    tableTint: "rgba(146, 64, 14, 0.14)",
  },
  "north-indian": {
    from: "#FFF7ED",
    mid: "#FED7AA",
    to: "#FB923C",
    accent: "#9A3412",
    ring: "#EA580C",
    tag: "Rich Curry",
    tableTint: "rgba(154, 52, 18, 0.12)",
  },
  "south-indian": {
    from: "#F0FDF4",
    mid: "#DCFCE7",
    to: "#FDE68A",
    accent: "#166534",
    ring: "#16A34A",
    tag: "Crispy Fresh",
    tableTint: "rgba(22, 101, 52, 0.11)",
  },
  chinese: {
    from: "#FEF2F2",
    mid: "#FECACA",
    to: "#FDBA74",
    accent: "#991B1B",
    ring: "#DC2626",
    tag: "Wok Tossed",
    tableTint: "rgba(153, 27, 27, 0.12)",
  },
  desserts: {
    from: "#FDF2F8",
    mid: "#FBCFE8",
    to: "#FDE68A",
    accent: "#9D174D",
    ring: "#EC4899",
    tag: "Sweet Treat",
    tableTint: "rgba(157, 23, 77, 0.1)",
  },
  chaat: {
    from: "#FEFCE8",
    mid: "#FEF08A",
    to: "#FDBA74",
    accent: "#92400E",
    ring: "#F97316",
    tag: "Tangy Street",
    tableTint: "rgba(180, 83, 9, 0.12)",
  },
  healthy: {
    from: "#ECFDF5",
    mid: "#BBF7D0",
    to: "#BAE6FD",
    accent: "#166534",
    ring: "#16A34A",
    tag: "Light & Clean",
    tableTint: "rgba(21, 128, 61, 0.1)",
  },
  seafood: {
    from: "#F0F9FF",
    mid: "#BAE6FD",
    to: "#FED7AA",
    accent: "#075985",
    ring: "#0EA5E9",
    tag: "Coastal Spice",
    tableTint: "rgba(7, 89, 133, 0.11)",
  },
  beverages: {
    from: "#FFF7ED",
    mid: "#FED7AA",
    to: "#E9D5FF",
    accent: "#7E22CE",
    ring: "#F97316",
    tag: "Chilled Sip",
    tableTint: "rgba(126, 34, 206, 0.1)",
  },
  default: {
    from: "#FFF7ED",
    mid: "#FFEDD5",
    to: "#FDBA74",
    accent: "#C2410C",
    ring: "#F97316",
    tag: "Chef Special",
    tableTint: "rgba(194, 65, 12, 0.1)",
  },
};

function FoodDishArtwork({ visual, uid }: { visual: FoodVisualKey; uid: string }) {
  switch (visual) {
    case "biryani":
      return (
        <svg viewBox="0 0 200 130" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-glow`} cx="50%" cy="46%" r="54%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-pot`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#C2410C" />
              <stop offset="50%" stopColor="#9A3412" />
              <stop offset="100%" stopColor="#6C230C" />
            </linearGradient>
            <linearGradient id={`${uid}-rim`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FDBA74" />
              <stop offset="100%" stopColor="#C2410C" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="64" r="56" fill={`url(#${uid}-glow)`} />
          {/* Ceramic coaster */}
          <ellipse cx="100" cy="105" rx="64" ry="12" fill="#451A03" opacity="0.16" />
          {/* Steam wisps */}
          <path d="M80 30 C76 21, 84 16, 80 8" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />
          <path d="M100 26 C95 16, 105 11, 100 3" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.92" />
          <path d="M120 31 C116 22, 124 17, 120 10" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" opacity="0.78" />
          {/* Handi body */}
          <path d="M48 61 C48 94, 67 107, 100 107 C133 107, 152 94, 152 61 Z" fill={`url(#${uid}-pot)`} />
          <path d="M52 74 Q100 88 148 74" fill="none" stroke={`url(#${uid}-rim)`} strokeWidth="2.5" opacity="0.55" />
          <ellipse cx="55" cy="70" rx="6" ry="10" fill="#EA580C" opacity="0.32" />
          {/* Rim */}
          <ellipse cx="100" cy="60" rx="52" ry="17" fill="#7C2D12" />
          <ellipse cx="100" cy="58" rx="48" ry="14" fill="#FEF3C7" />
          {/* Layered saffron basmati */}
          <ellipse cx="85" cy="55" rx="22" ry="7" fill="#FDE68A" />
          <ellipse cx="116" cy="57" rx="18" ry="6" fill="#F59E0B" opacity="0.58" />
          <ellipse cx="100" cy="60" rx="16" ry="5" fill="#FB923C" opacity="0.65" />
          {/* Grains */}
          <rect x="70" y="54" width="8" height="2.6" rx="1.3" transform="rotate(-14 70 54)" fill="#FFFFFF" />
          <rect x="88" y="51" width="8" height="2.6" rx="1.3" transform="rotate(11 88 51)" fill="#F97316" />
          <rect x="104" y="52" width="9" height="2.6" rx="1.3" transform="rotate(-8 104 52)" fill="#FFFFFF" />
          <rect x="119" y="57" width="8" height="2.6" rx="1.3" transform="rotate(17 119 57)" fill="#FDE047" />
          <rect x="80" y="61" width="7" height="2.4" rx="1.2" transform="rotate(20 80 61)" fill="#FFFBEB" />
          {/* Caramelized birista onions */}
          <path d="M77 61 Q84 55 91 62" fill="none" stroke="#92400E" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M107 62 Q115 55 123 61" fill="none" stroke="#78350F" strokeWidth="2.4" strokeLinecap="round" />
          {/* Egg slice & mint garnish */}
          <ellipse cx="122" cy="52" rx="9" ry="5" transform="rotate(14 122 52)" fill="#FFFFFF" />
          <circle cx="122" cy="52" r="2.8" fill="#F59E0B" />
          <ellipse cx="94" cy="48" rx="8.5" ry="3.8" transform="rotate(-24 94 48)" fill="#16A34A" />
          <ellipse cx="103" cy="49" rx="7.5" ry="3.4" transform="rotate(22 103 49)" fill="#22C55E" />
          <circle cx="88" cy="58" r="2.2" fill="#DC2626" opacity="0.85" />
          {/* Raita katori */}
          <circle cx="163" cy="95" r="15" fill="#F5F5F4" stroke="#E7E5E4" strokeWidth="1.5" />
          <circle cx="163" cy="94" r="11.5" fill="#FFFBEB" />
          <circle cx="161" cy="92" r="2" fill="#16A34A" />
          <circle cx="167" cy="96" r="1.4" fill="#DC2626" />
        </svg>
      );
    case "north-indian":
      return (
        <svg viewBox="0 0 200 130" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-curry`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FB923C" />
              <stop offset="55%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#C2410C" />
            </linearGradient>
            <linearGradient id={`${uid}-naan`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          {/* Garlic Butter Naan */}
          <ellipse cx="136" cy="56" rx="40" ry="26" transform="rotate(-22 136 56)" fill={`url(#${uid}-naan)`} stroke="#D97706" strokeWidth="1.5" />
          <ellipse cx="126" cy="48" rx="7" ry="4" transform="rotate(-14 126 48)" fill="#92400E" opacity="0.4" />
          <ellipse cx="147" cy="56" rx="8" ry="4.5" transform="rotate(10 147 56)" fill="#92400E" opacity="0.32" />
          <circle cx="138" cy="44" r="2.2" fill="#16A34A" />
          <circle cx="142" cy="64" r="2" fill="#16A34A" />
          {/* Shadow */}
          <ellipse cx="86" cy="103" rx="50" ry="11" fill="#451A03" opacity="0.16" />
          {/* Kadai */}
          <path d="M36 62 C36 95, 56 105, 86 105 C116 105, 136 95, 136 62 Z" fill="#292524" />
          <path d="M36 66 C21 59, 21 75, 38 77" fill="none" stroke="#1C1917" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M136 66 C151 59, 151 75, 134 77" fill="none" stroke="#1C1917" strokeWidth="4.5" strokeLinecap="round" />
          <ellipse cx="86" cy="61" rx="49" ry="16" fill="#44403C" />
          <ellipse cx="86" cy="60" rx="44" ry="13.5" fill={`url(#${uid}-curry)`} />
          {/* Cream swirl */}
          <path d="M62 60 C72 50, 99 50, 108 59 C115 66, 82 71, 73 63 C68 58, 84 55, 93 59" fill="none" stroke="#FFFBEB" strokeWidth="3.2" strokeLinecap="round" opacity="0.94" />
          {/* Paneer tikka cubes */}
          <rect x="69" y="53" width="13" height="9.5" rx="3" transform="rotate(-9 69 53)" fill="#FEF3C7" stroke="#FDE68A" strokeWidth="1" />
          <rect x="91" y="54" width="12" height="9" rx="3" transform="rotate(11 91 54)" fill="#FFFBEB" stroke="#FDE68A" strokeWidth="1" />
          <rect x="81" y="62" width="11" height="8" rx="2.5" transform="rotate(-4 81 62)" fill="#FEF3C7" />
          {/* Coriander & butter pat */}
          <circle cx="86" cy="51" r="3.4" fill="#16A34A" />
          <circle cx="92" cy="52" r="2.6" fill="#22C55E" />
          <circle cx="67" cy="62" r="2.6" fill="#16A34A" />
          <rect x="97" y="63" width="7" height="5" rx="1.5" fill="#FDE047" opacity="0.9" />
        </svg>
      );
    case "south-indian":
      return (
        <svg viewBox="0 0 200 130" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-leaf`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22C55E" />
              <stop offset="100%" stopColor="#15803D" />
            </linearGradient>
            <linearGradient id={`${uid}-dosa`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#D97706" />
              <stop offset="45%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          {/* Banana leaf */}
          <ellipse cx="100" cy="76" rx="80" ry="34" fill={`url(#${uid}-leaf)`} />
          <path d="M22 76 L178 76" stroke="#86EFAC" strokeWidth="2" opacity="0.6" />
          <path d="M55 54 L70 76 M95 45 L105 76 M135 49 L140 76" stroke="#4ADE80" strokeWidth="1" opacity="0.35" />
          {/* Golden Masala Dosa */}
          <path d="M36 74 C48 40, 144 36, 166 68 C148 80, 60 85, 36 74 Z" fill={`url(#${uid}-dosa)`} />
          <path d="M44 71 C58 46, 136 44, 158 66" fill="none" stroke="#FEF3C7" strokeWidth="4.2" opacity="0.72" />
          <path d="M62 66 C88 53, 122 53, 140 64" fill="none" stroke="#92400E" strokeWidth="2.4" strokeDasharray="5 4" opacity="0.48" />
          <ellipse cx="161" cy="68" rx="6.5" ry="9" fill="#92400E" />
          <ellipse cx="160" cy="68" rx="3.8" ry="6" fill="#FDE68A" />
          {/* Sambar bowl */}
          <circle cx="64" cy="94" r="16" fill="#F5F5F4" stroke="#D6D3D1" strokeWidth="1.5" />
          <circle cx="64" cy="93" r="12.5" fill="#EA580C" />
          <circle cx="60" cy="90" r="2.2" fill="#FEF08A" />
          <circle cx="68" cy="95" r="2" fill="#16A34A" />
          {/* Coconut chutney */}
          <circle cx="102" cy="98" r="15" fill="#F5F5F4" stroke="#D6D3D1" strokeWidth="1.5" />
          <circle cx="102" cy="97" r="11.5" fill="#FFFFFF" />
          <circle cx="100" cy="95" r="1.8" fill="#1C1917" opacity="0.55" />
          <circle cx="105" cy="99" r="1.8" fill="#16A34A" />
          {/* Red tomato chutney */}
          <circle cx="138" cy="93" r="14" fill="#F5F5F4" stroke="#D6D3D1" strokeWidth="1.5" />
          <circle cx="138" cy="92" r="10.8" fill="#DC2626" />
          <circle cx="136" cy="90" r="1.8" fill="#FDE047" />
        </svg>
      );
    case "chinese":
      return (
        <svg viewBox="0 0 200 130" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-bowl`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#991B1B" />
            </linearGradient>
          </defs>
          {/* Chopsticks */}
          <line x1="120" y1="22" x2="170" y2="62" stroke="#78350F" strokeWidth="4.6" strokeLinecap="round" />
          <line x1="134" y1="18" x2="176" y2="52" stroke="#92400E" strokeWidth="4" strokeLinecap="round" />
          {/* Shadow */}
          <ellipse cx="95" cy="106" rx="48" ry="9" fill="#7F1D1D" opacity="0.18" />
          {/* Bowl */}
          <path d="M44 63 C44 96, 65 107, 95 107 C125 107, 146 96, 146 63 Z" fill={`url(#${uid}-bowl)`} />
          <path d="M51 75 Q95 88 139 75" fill="none" stroke="#FDE047" strokeWidth="2.6" opacity="0.78" />
          <ellipse cx="95" cy="61" rx="51" ry="15" fill="#7F1D1D" />
          <ellipse cx="95" cy="60" rx="46" ry="12.5" fill="#FEF3C7" />
          {/* Hakka noodles */}
          <path d="M56 61 C67 49, 82 68, 95 55 C108 44, 122 66, 134 56" fill="none" stroke="#D97706" strokeWidth="4.6" strokeLinecap="round" />
          <path d="M64 54 C77 65, 93 46, 107 60 C118 69, 126 54, 135 62" fill="none" stroke="#FBBF24" strokeWidth="3.8" strokeLinecap="round" />
          <path d="M68 65 C81 52, 98 69, 114 55" fill="none" stroke="#F59E0B" strokeWidth="3.2" strokeLinecap="round" />
          {/* Capsicums, scallions & chili */}
          <rect x="75" y="51" width="10" height="4.2" rx="2" transform="rotate(-22 75 51)" fill="#16A34A" />
          <rect x="108" y="52" width="9" height="4.2" rx="2" transform="rotate(18 108 52)" fill="#22C55E" />
          <circle cx="94" cy="51" r="3.4" fill="#DC2626" />
          <circle cx="118" cy="61" r="2.8" fill="#F97316" />
          <circle cx="72" cy="62" r="2.4" fill="#16A34A" />
        </svg>
      );
    case "desserts":
      return (
        <svg viewBox="0 0 200 130" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-gj`} cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#EA580C" />
              <stop offset="60%" stopColor="#9A3412" />
              <stop offset="100%" stopColor="#451A03" />
            </radialGradient>
          </defs>
          {/* Porcelain plate */}
          <ellipse cx="100" cy="94" rx="68" ry="19" fill="#FFFFFF" stroke="#FBCFE8" strokeWidth="2.5" />
          <ellipse cx="100" cy="92" rx="52" ry="13" fill="#FDF2F8" />
          <ellipse cx="100" cy="92" rx="42" ry="9.5" fill="#F59E0B" opacity="0.45" />
          {/* Gulab Jamuns with specular gloss */}
          <circle cx="79" cy="79" r="18" fill={`url(#${uid}-gj)`} />
          <ellipse cx="73" cy="71" rx="5" ry="3" transform="rotate(-25 73 71)" fill="#FED7AA" opacity="0.5" />
          <circle cx="120" cy="80" r="17" fill={`url(#${uid}-gj)`} />
          <ellipse cx="114" cy="72" rx="4.5" ry="2.8" transform="rotate(-25 114 72)" fill="#FED7AA" opacity="0.5" />
          <circle cx="100" cy="59" r="18" fill={`url(#${uid}-gj)`} />
          <ellipse cx="94" cy="51" rx="5.5" ry="3.2" transform="rotate(-25 94 51)" fill="#FED7AA" opacity="0.6" />
          {/* Pistachio slivers */}
          <ellipse cx="101" cy="48" rx="5" ry="2.2" transform="rotate(-18 101 48)" fill="#4ADE80" />
          <ellipse cx="108" cy="52" rx="4" ry="2" transform="rotate(24 108 52)" fill="#16A34A" />
          <ellipse cx="77" cy="70" rx="4" ry="1.8" transform="rotate(14 77 70)" fill="#4ADE80" />
          {/* Rose petals & saffron strands */}
          <ellipse cx="62" cy="92" rx="5" ry="2.6" transform="rotate(-16 62 92)" fill="#EC4899" opacity="0.78" />
          <ellipse cx="139" cy="90" rx="5.5" ry="2.8" transform="rotate(18 139 90)" fill="#F472B6" opacity="0.78" />
          <path d="M93 46 L102 41" stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "chaat":
      return (
        <svg viewBox="0 0 200 130" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          {/* Craft paper boat */}
          <path d="M30 85 L170 85 L154 107 L46 107 Z" fill="#FED7AA" stroke="#EA580C" strokeWidth="1.8" />
          <path d="M36 88 L164 88" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.55" />
          {/* Puris */}
          <circle cx="66" cy="74" r="18" fill="#F59E0B" stroke="#B45309" strokeWidth="1.6" />
          <ellipse cx="66" cy="69" rx="11.5" ry="7" fill="#FFFBEB" />
          <circle cx="66" cy="69" r="5" fill="#16A34A" />
          <circle cx="101" cy="66" r="20" fill="#FBBF24" stroke="#B45309" strokeWidth="1.6" />
          <ellipse cx="101" cy="60" rx="12.5" ry="7.5" fill="#FFFBEB" />
          <circle cx="101" cy="60" r="5.5" fill="#DC2626" />
          <circle cx="135" cy="75" r="17" fill="#F59E0B" stroke="#B45309" strokeWidth="1.6" />
          <ellipse cx="135" cy="70" rx="10.5" ry="6.2" fill="#FFFBEB" />
          <circle cx="135" cy="70" r="4.5" fill="#EA580C" />
          {/* Golden sev sprinkles */}
          <rect x="85" y="70" width="14" height="2.4" rx="1.2" transform="rotate(-14 85 70)" fill="#FDE047" />
          <rect x="110" y="72" width="13" height="2.4" rx="1.2" transform="rotate(18 110 72)" fill="#FDE047" />
          <rect x="54" y="79" width="12" height="2.2" rx="1.1" transform="rotate(12 54 79)" fill="#FDE047" />
          {/* Pomegranate jewels */}
          <circle cx="97" cy="56" r="2.6" fill="#E11D48" />
          <circle cx="71" cy="65" r="2.3" fill="#E11D48" />
          <circle cx="131" cy="66" r="2.3" fill="#E11D48" />
          <circle cx="107" cy="63" r="2" fill="#BE123C" />
        </svg>
      );
    case "healthy":
      return (
        <svg viewBox="0 0 200 130" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <ellipse cx="100" cy="103" rx="50" ry="10" fill="#14532D" opacity="0.14" />
          <path d="M44 62 C44 95, 65 106, 100 106 C135 106, 156 95, 156 62 Z" fill="#FFFFFF" stroke="#E7E5E4" strokeWidth="2.2" />
          <ellipse cx="100" cy="60" rx="54" ry="18" fill="#F0FDF4" stroke="#BBF7D0" strokeWidth="2" />
          {/* Avocado fan */}
          <ellipse cx="71" cy="58" rx="14" ry="8" transform="rotate(-24 71 58)" fill="#16A34A" />
          <ellipse cx="77" cy="59" rx="10" ry="5.5" transform="rotate(-12 77 59)" fill="#86EFAC" />
          {/* Roasted sweet potato */}
          <circle cx="104" cy="53" r="9.5" fill="#F97316" />
          <circle cx="118" cy="57" r="8" fill="#FDBA74" />
          {/* Greens & cherry tomatoes */}
          <ellipse cx="130" cy="62" rx="12" ry="6.5" transform="rotate(14 130 62)" fill="#15803D" />
          <circle cx="88" cy="66" r="5.5" fill="#EF4444" />
          <circle cx="103" cy="66" r="5" fill="#F43F5E" />
          <circle cx="116" cy="66" r="3.6" fill="#FDE047" />
          {/* Sesame */}
          <circle cx="98" cy="57" r="1.6" fill="#FFFFFF" />
          <circle cx="106" cy="59" r="1.6" fill="#FFFFFF" />
          <circle cx="86" cy="52" r="1.8" fill="#15803D" />
        </svg>
      );
    case "seafood":
      return (
        <svg viewBox="0 0 200 130" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <ellipse cx="100" cy="83" rx="68" ry="27" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="2.5" />
          <ellipse cx="100" cy="81" rx="54" ry="20" fill="#FFEDD5" />
          {/* Spiced masala prawns */}
          <path d="M62 82 C62 56, 104 48, 115 66 C104 68, 81 68, 76 84 Z" fill="#F97316" stroke="#C2410C" strokeWidth="1.6" />
          <path d="M98 94 C98 69, 136 58, 145 76 C132 80, 114 80, 109 96 Z" fill="#EA580C" stroke="#9A3412" strokeWidth="1.6" />
          {/* Fresh lemon wedge */}
          <path d="M58 96 A19 19 0 0 1 92 96 Z" fill="#FDE047" stroke="#EAB308" strokeWidth="1.6" />
          <path d="M63 95 A14 14 0 0 1 87 95 Z" fill="#FEF9C3" />
          {/* Herbs */}
          <circle cx="107" cy="58" r="3.4" fill="#16A34A" />
          <circle cx="114" cy="61" r="2.8" fill="#22C55E" />
          <circle cx="136" cy="87" r="2.8" fill="#16A34A" />
        </svg>
      );
    case "beverages":
      return (
        <svg viewBox="0 0 200 130" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-lassi`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#FDE68A" />
            </linearGradient>
          </defs>
          {/* Straw */}
          <line x1="116" y1="20" x2="100" y2="62" stroke="#EA580C" strokeWidth="5" strokeLinecap="round" />
          <ellipse cx="100" cy="109" rx="34" ry="7" fill="#7C2D12" opacity="0.16" />
          {/* Glass */}
          <path d="M70 40 L130 40 L120 107 L80 107 Z" fill="#FFFFFF" stroke="#FED7AA" strokeWidth="2.8" />
          <path d="M74 51 L126 51 L118 103 L82 103 Z" fill={`url(#${uid}-lassi)`} />
          {/* Whipped froth */}
          <ellipse cx="100" cy="45" rx="26" ry="8.5" fill="#FFFBEB" />
          <ellipse cx="92" cy="41" rx="11.5" ry="5.5" fill="#FFFFFF" />
          <ellipse cx="109" cy="42" rx="10.5" ry="5" fill="#FFFFFF" />
          {/* Pistachio & saffron */}
          <circle cx="93" cy="42" r="2.6" fill="#22C55E" />
          <circle cx="105" cy="44" r="2.2" fill="#16A34A" />
          <circle cx="99" cy="46" r="2" fill="#F97316" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 200 130" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <ellipse cx="100" cy="82" rx="64" ry="24" fill="#FFFFFF" stroke="#FED7AA" strokeWidth="2.5" />
          <ellipse cx="100" cy="79" rx="48" ry="16" fill="#FFEDD5" />
          <circle cx="100" cy="69" r="23" fill="#F97316" />
          <circle cx="100" cy="67" r="16" fill="#FDBA74" />
          <ellipse cx="95" cy="62" rx="7" ry="3.4" transform="rotate(-18 95 62)" fill="#16A34A" />
          <ellipse cx="106" cy="64" rx="6" ry="3" transform="rotate(20 106 64)" fill="#22C55E" />
        </svg>
      );
  }
}

export function FoodVisual({
  cuisine,
  name,
  categories,
  visual,
  className = "h-36 w-full",
  showTag = false,
}: {
  cuisine?: string;
  name?: string;
  categories?: string[];
  visual?: FoodVisualKey;
  className?: string;
  showTag?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const key = visual ?? resolveFoodVisual(cuisine, name, categories);
  const theme = VISUAL_THEMES[key];

  return (
    <div
      className={`relative overflow-hidden select-none flex items-center justify-center ${className}`}
      style={{
        background: `linear-gradient(135deg, ${theme.from} 0%, ${theme.mid} 52%, ${theme.to} 100%)`,
      }}
    >
      {/* Editorial studio tabletop shadow */}
      <div
        className="absolute inset-x-0 bottom-0 h-[34%]"
        style={{ background: `linear-gradient(to top, ${theme.tableTint}, transparent)` }}
      />
      {/* Soft bokeh light orbs */}
      <div
        className="absolute -top-9 -right-9 w-28 h-28 rounded-full opacity-25 blur-[2px]"
        style={{ background: theme.ring }}
      />
      <div
        className="absolute -bottom-10 -left-9 w-28 h-28 rounded-full opacity-25"
        style={{ background: "#FFFFFF" }}
      />
      <div className="relative w-full h-full flex items-center justify-center p-1">
        <FoodDishArtwork visual={key} uid={uid} />
      </div>
      {showTag && (
        <span
          className="absolute bottom-2 left-2.5 px-2.5 py-0.5 rounded-full bg-white/90 backdrop-blur-sm text-[10px] font-extrabold uppercase tracking-wider shadow-sm border border-white/60"
          style={{ color: theme.accent }}
        >
          {cuisine || theme.tag}
        </span>
      )}
    </div>
  );
}
