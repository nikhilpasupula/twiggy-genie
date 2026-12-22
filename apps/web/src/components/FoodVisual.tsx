"use client";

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
  visual: FoodVisualKey;
  cuisine?: string;
  query?: string;
}> = [
  { id: "biryani", label: "Biryani", visual: "biryani", cuisine: "Biryani" },
  { id: "north-indian", label: "North Indian", visual: "north-indian", cuisine: "North Indian" },
  { id: "south-indian", label: "South Indian", visual: "south-indian", cuisine: "South Indian" },
  { id: "chinese", label: "Chinese", visual: "chinese", cuisine: "Chinese" },
  { id: "desserts", label: "Desserts", visual: "desserts", cuisine: "Desserts" },
  { id: "chaat", label: "Chaat", visual: "chaat", cuisine: "Street Food" },
  { id: "healthy", label: "Healthy", visual: "healthy", cuisine: "Healthy" },
  { id: "seafood", label: "Seafood", visual: "seafood", cuisine: "Seafood" },
  { id: "beverages", label: "Beverages", visual: "beverages", query: "lassi" },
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
  { from: string; to: string; accent: string; ring: string; tag: string }
> = {
  biryani: { from: "#FEF3C7", to: "#FDBA74", accent: "#C2410C", ring: "#F59E0B", tag: "Royal Dum" },
  "north-indian": { from: "#FFEDD5", to: "#FCA5A5", accent: "#9A3412", ring: "#F97316", tag: "Rich Curry" },
  "south-indian": { from: "#ECFDF5", to: "#FDE68A", accent: "#15803D", ring: "#16A34A", tag: "Crispy Fresh" },
  chinese: { from: "#FEE2E2", to: "#FDBA74", accent: "#B91C1C", ring: "#EA580C", tag: "Wok Tossed" },
  desserts: { from: "#FCE7F3", to: "#FDE68A", accent: "#9D174D", ring: "#EC4899", tag: "Sweet Treat" },
  chaat: { from: "#FEF9C3", to: "#FED7AA", accent: "#B45309", ring: "#F97316", tag: "Tangy Street" },
  healthy: { from: "#DCFCE7", to: "#BAE6FD", accent: "#166534", ring: "#16A34A", tag: "Light & Clean" },
  seafood: { from: "#E0F2FE", to: "#FED7AA", accent: "#0369A1", ring: "#0EA5E9", tag: "Coastal Spice" },
  beverages: { from: "#FFEDD5", to: "#E9D5FF", accent: "#7E22CE", ring: "#F97316", tag: "Chilled Sip" },
  default: { from: "#FFF7ED", to: "#FED7AA", accent: "#C2410C", ring: "#F97316", tag: "Chef Special" },
};

function FoodDishArtwork({ visual }: { visual: FoodVisualKey }) {
  switch (visual) {
    case "biryani":
      return (
        <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="b-glow" cx="50%" cy="48%" r="55%">
              <stop offset="0%" stopColor="#FFF7ED" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="b-pot" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#B45309" />
              <stop offset="100%" stopColor="#7C2D12" />
            </linearGradient>
          </defs>
          <circle cx="90" cy="62" r="52" fill="url(#b-glow)" />
          {/* Steam curls */}
          <path d="M72 28 C68 20, 76 16, 72 9" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />
          <path d="M90 25 C86 16, 94 12, 90 5" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.9" />
          <path d="M108 29 C104 21, 112 17, 108 11" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.75" />
          {/* Handi body */}
          <ellipse cx="90" cy="96" rx="42" ry="9" fill="#451A03" opacity="0.18" />
          <path d="M44 58 C44 88, 60 98, 90 98 C120 98, 136 88, 136 58 Z" fill="url(#b-pot)" />
          <ellipse cx="90" cy="57" rx="46" ry="15" fill="#9A3412" />
          {/* Fluffy saffron rice */}
          <ellipse cx="90" cy="55" rx="41" ry="12" fill="#FEF3C7" />
          <ellipse cx="78" cy="52" rx="18" ry="6" fill="#FDE68A" />
          <ellipse cx="104" cy="54" rx="14" ry="5" fill="#F59E0B" opacity="0.55" />
          <ellipse cx="89" cy="57" rx="12" ry="4" fill="#FB923C" opacity="0.65" />
          {/* Rice grains & caramelized onions */}
          <rect x="66" y="51" width="7" height="2.4" rx="1.2" transform="rotate(-14 66 51)" fill="#FFFFFF" />
          <rect x="82" y="48" width="7" height="2.4" rx="1.2" transform="rotate(10 82 48)" fill="#F97316" />
          <rect x="96" y="50" width="8" height="2.4" rx="1.2" transform="rotate(-8 96 50)" fill="#FFFFFF" />
          <rect x="108" y="54" width="7" height="2.4" rx="1.2" transform="rotate(18 108 54)" fill="#FDE047" />
          <path d="M74 58 Q80 54 85 59" fill="none" stroke="#92400E" strokeWidth="2" strokeLinecap="round" />
          <path d="M98 58 Q104 54 110 59" fill="none" stroke="#78350F" strokeWidth="2" strokeLinecap="round" />
          {/* Mint sprig */}
          <ellipse cx="88" cy="46" rx="7" ry="3.2" transform="rotate(-24 88 46)" fill="#16A34A" />
          <ellipse cx="95" cy="47" rx="6.5" ry="3" transform="rotate(22 95 47)" fill="#22C55E" />
          {/* Copper rim highlight */}
          <path d="M52 72 Q90 82 128 72" fill="none" stroke="#FDBA74" strokeWidth="2" opacity="0.45" />
        </svg>
      );
    case "north-indian":
      return (
        <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="ni-curry" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
          </defs>
          {/* Naan bread behind */}
          <ellipse cx="122" cy="54" rx="34" ry="22" transform="rotate(-22 122 54)" fill="#FDE68A" stroke="#D97706" strokeWidth="1.5" />
          <ellipse cx="114" cy="48" rx="6" ry="3.5" transform="rotate(-15 114 48)" fill="#B45309" opacity="0.45" />
          <ellipse cx="131" cy="54" rx="7" ry="4" transform="rotate(10 131 54)" fill="#92400E" opacity="0.35" />
          <ellipse cx="121" cy="60" rx="5" ry="3" fill="#B45309" opacity="0.35" />
          {/* Kadai shadow & bowl */}
          <ellipse cx="78" cy="94" rx="44" ry="9" fill="#451A03" opacity="0.16" />
          <path d="M32 58 C32 88, 50 96, 78 96 C106 96, 124 88, 124 58 Z" fill="#44403C" />
          {/* Handles */}
          <path d="M32 62 C20 56, 20 70, 34 72" fill="none" stroke="#292524" strokeWidth="4" strokeLinecap="round" />
          <path d="M124 62 C136 56, 136 70, 122 72" fill="none" stroke="#292524" strokeWidth="4" strokeLinecap="round" />
          {/* Curry surface */}
          <ellipse cx="78" cy="57" rx="42" ry="14" fill="#57534E" />
          <ellipse cx="78" cy="57" rx="38" ry="11.5" fill="url(#ni-curry)" />
          {/* Cream swirl */}
          <path d="M58 57 C66 49, 89 49, 97 56 C103 62, 74 66, 67 59 C63 55, 76 53, 84 56" fill="none" stroke="#FFFBEB" strokeWidth="2.8" strokeLinecap="round" opacity="0.92" />
          {/* Paneer cubes */}
          <rect x="64" y="51" width="11" height="8" rx="2.5" transform="rotate(-8 64 51)" fill="#FEF3C7" stroke="#FDE68A" strokeWidth="1" />
          <rect x="82" y="52" width="10" height="8" rx="2.5" transform="rotate(11 82 52)" fill="#FFFBEB" stroke="#FDE68A" strokeWidth="1" />
          <rect x="73" y="58" width="10" height="7" rx="2" transform="rotate(-4 73 58)" fill="#FEF3C7" />
          {/* Cilantro garnish */}
          <circle cx="77" cy="49" r="3" fill="#16A34A" />
          <circle cx="82" cy="50" r="2.5" fill="#22C55E" />
          <circle cx="62" cy="58" r="2.2" fill="#16A34A" />
        </svg>
      );
    case "south-indian":
      return (
        <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
          {/* Banana leaf backdrop */}
          <ellipse cx="90" cy="70" rx="68" ry="30" fill="#16A34A" opacity="0.92" />
          <path d="M24 70 L156 70" stroke="#86EFAC" strokeWidth="1.8" opacity="0.55" />
          {/* Rolled golden masala dosa */}
          <path d="M36 72 C46 42, 128 38, 146 66 C132 76, 56 80, 36 72 Z" fill="#F59E0B" />
          <path d="M40 70 C54 47, 122 44, 140 64" fill="none" stroke="#FDE68A" strokeWidth="4" opacity="0.85" />
          <path d="M56 64 C78 52, 108 52, 124 62" fill="none" stroke="#B45309" strokeWidth="2.5" strokeDasharray="4 4" opacity="0.55" />
          <ellipse cx="143" cy="66" rx="6" ry="8" fill="#D97706" />
          {/* Sambar katori */}
          <circle cx="58" cy="84" r="14" fill="#E7E5E4" />
          <circle cx="58" cy="84" r="11" fill="#EA580C" />
          <circle cx="55" cy="82" r="2" fill="#FEF08A" />
          <circle cx="62" cy="86" r="1.8" fill="#16A34A" />
          {/* Coconut chutney katori */}
          <circle cx="92" cy="88" r="13" fill="#E7E5E4" />
          <circle cx="92" cy="88" r="10" fill="#F8FAFC" />
          <circle cx="91" cy="87" r="1.6" fill="#1C1917" opacity="0.5" />
          <circle cx="95" cy="90" r="1.4" fill="#16A34A" />
          {/* Tomato chutney katori */}
          <circle cx="124" cy="84" r="12" fill="#E7E5E4" />
          <circle cx="124" cy="84" r="9.5" fill="#DC2626" />
          <circle cx="122" cy="82" r="1.5" fill="#FDE047" />
        </svg>
      );
    case "chinese":
      return (
        <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
          {/* Chopsticks */}
          <line x1="110" y1="22" x2="152" y2="56" stroke="#92400E" strokeWidth="4" strokeLinecap="round" />
          <line x1="122" y1="18" x2="158" y2="48" stroke="#78350F" strokeWidth="3.5" strokeLinecap="round" />
          {/* Bowl shadow */}
          <ellipse cx="86" cy="97" rx="42" ry="8" fill="#7F1D1D" opacity="0.16" />
          {/* Red noodle bowl */}
          <path d="M40 58 C40 88, 58 98, 86 98 C114 98, 132 88, 132 58 Z" fill="#DC2626" />
          <path d="M45 68 Q86 79 127 68" fill="none" stroke="#FDE047" strokeWidth="2.5" opacity="0.7" />
          <ellipse cx="86" cy="57" rx="46" ry="13" fill="#B91C1C" />
          <ellipse cx="86" cy="56" rx="41" ry="11" fill="#FEF3C7" />
          {/* Twirled noodles */}
          <path d="M52 57 C62 47, 74 63, 86 52 C98 43, 110 61, 120 53" fill="none" stroke="#F59E0B" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M58 51 C70 60, 84 44, 96 57 C106 64, 114 51, 121 58" fill="none" stroke="#FDE047" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M62 60 C74 49, 88 64, 102 52" fill="none" stroke="#D97706" strokeWidth="3" strokeLinecap="round" />
          {/* Veggies & chili oil */}
          <rect x="68" y="48" width="9" height="4" rx="2" transform="rotate(-22 68 48)" fill="#16A34A" />
          <rect x="96" y="49" width="8" height="4" rx="2" transform="rotate(18 96 49)" fill="#22C55E" />
          <circle cx="84" cy="49" r="3" fill="#EF4444" />
          <circle cx="106" cy="57" r="2.5" fill="#F97316" />
        </svg>
      );
    case "desserts":
      return (
        <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
          {/* Dessert plate */}
          <ellipse cx="90" cy="86" rx="58" ry="16" fill="#FFFFFF" stroke="#FBCFE8" strokeWidth="2.5" />
          <ellipse cx="90" cy="84" rx="44" ry="11" fill="#FDF2F8" />
          {/* Syrup pool */}
          <ellipse cx="90" cy="84" rx="36" ry="8.5" fill="#F59E0B" opacity="0.45" />
          {/* Warm gulab jamun trio */}
          <circle cx="72" cy="74" r="16" fill="#7C2D12" />
          <circle cx="67" cy="68" r="5" fill="#C2410C" opacity="0.65" />
          <circle cx="106" cy="75" r="15" fill="#9A3412" />
          <circle cx="101" cy="69" r="4.5" fill="#EA580C" opacity="0.65" />
          <circle cx="90" cy="56" r="16" fill="#78350F" />
          <circle cx="85" cy="50" r="5.5" fill="#D97706" opacity="0.7" />
          {/* Pistachio slivers */}
          <ellipse cx="90" cy="46" rx="4.5" ry="2" transform="rotate(-18 90 46)" fill="#4ADE80" />
          <ellipse cx="96" cy="49" rx="3.5" ry="1.8" transform="rotate(24 96 49)" fill="#22C55E" />
          <ellipse cx="70" cy="66" rx="3.5" ry="1.7" transform="rotate(14 70 66)" fill="#4ADE80" />
          {/* Saffron strands & rose petals */}
          <circle cx="56" cy="84" r="3" fill="#EC4899" opacity="0.7" />
          <circle cx="123" cy="82" r="3.5" fill="#F472B6" opacity="0.7" />
          <path d="M84 44 L92 40" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "chaat":
      return (
        <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
          {/* Paper boat / plate */}
          <path d="M30 78 L150 78 L136 96 L44 96 Z" fill="#FED7AA" stroke="#EA580C" strokeWidth="1.5" />
          {/* Crisp puris */}
          <circle cx="62" cy="68" r="16" fill="#F59E0B" stroke="#B45309" strokeWidth="1.5" />
          <ellipse cx="62" cy="64" rx="10" ry="6" fill="#FFFBEB" />
          <circle cx="62" cy="64" r="4" fill="#16A34A" />
          <circle cx="92" cy="62" r="18" fill="#FBBF24" stroke="#B45309" strokeWidth="1.5" />
          <ellipse cx="92" cy="57" rx="11" ry="6.5" fill="#FFFBEB" />
          <circle cx="92" cy="57" r="4.5" fill="#DC2626" />
          <circle cx="120" cy="69" r="15" fill="#F59E0B" stroke="#B45309" strokeWidth="1.5" />
          <ellipse cx="120" cy="65" rx="9" ry="5.5" fill="#FFFBEB" />
          <circle cx="120" cy="65" r="3.5" fill="#EA580C" />
          {/* Sev & pomegranate jewel sprinkles */}
          <rect x="78" y="64" width="12" height="2" rx="1" transform="rotate(-14 78 64)" fill="#FDE047" />
          <rect x="98" y="66" width="11" height="2" rx="1" transform="rotate(18 98 66)" fill="#FDE047" />
          <rect x="52" y="72" width="10" height="2" rx="1" transform="rotate(12 52 72)" fill="#FDE047" />
          <circle cx="88" cy="53" r="2.2" fill="#E11D48" />
          <circle cx="67" cy="60" r="2" fill="#E11D48" />
          <circle cx="116" cy="61" r="2" fill="#E11D48" />
        </svg>
      );
    case "healthy":
      return (
        <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
          <ellipse cx="90" cy="94" rx="44" ry="9" fill="#14532D" opacity="0.14" />
          <path d="M40 58 C40 88, 58 96, 90 96 C122 96, 140 88, 140 58 Z" fill="#FFFFFF" stroke="#E7E5E4" strokeWidth="2" />
          <ellipse cx="90" cy="56" rx="48" ry="16" fill="#F0FDF4" stroke="#BBF7D0" strokeWidth="2" />
          {/* Avocado fan */}
          <ellipse cx="64" cy="54" rx="12" ry="7" transform="rotate(-24 64 54)" fill="#22C55E" />
          <ellipse cx="69" cy="55" rx="9" ry="5" transform="rotate(-12 69 55)" fill="#86EFAC" />
          {/* Roasted sweet potato / grains */}
          <circle cx="94" cy="50" r="8" fill="#F97316" opacity="0.88" />
          <circle cx="106" cy="53" r="7" fill="#FDBA74" />
          {/* Greens & cherry tomatoes */}
          <ellipse cx="116" cy="58" rx="11" ry="6" transform="rotate(14 116 58)" fill="#16A34A" />
          <circle cx="80" cy="62" r="5" fill="#EF4444" />
          <circle cx="92" cy="61" r="4.5" fill="#F43F5E" />
          <circle cx="103" cy="62" r="3" fill="#FDE047" />
          {/* Sesame seeds */}
          <circle cx="88" cy="54" r="1.4" fill="#FFFFFF" />
          <circle cx="95" cy="56" r="1.4" fill="#FFFFFF" />
          <circle cx="78" cy="49" r="1.5" fill="#15803D" />
        </svg>
      );
    case "seafood":
      return (
        <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
          <ellipse cx="90" cy="76" rx="58" ry="24" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="2.5" />
          <ellipse cx="90" cy="75" rx="46" ry="18" fill="#FFEDD5" />
          {/* Masala prawns curve */}
          <path d="M56 76 C56 54, 92 46, 102 62 C92 64, 72 64, 68 78 Z" fill="#F97316" stroke="#C2410C" strokeWidth="1.5" />
          <path d="M88 86 C88 64, 122 54, 130 70 C118 74, 102 74, 98 88 Z" fill="#EA580C" stroke="#9A3412" strokeWidth="1.5" />
          {/* Lemon wedge */}
          <path d="M54 88 A16 16 0 0 1 82 88 Z" fill="#FDE047" stroke="#EAB308" strokeWidth="1.5" />
          <path d="M58 87 A12 12 0 0 1 78 87 Z" fill="#FEF9C3" />
          {/* Herbs */}
          <circle cx="96" cy="55" r="3" fill="#16A34A" />
          <circle cx="102" cy="58" r="2.5" fill="#22C55E" />
          <circle cx="122" cy="80" r="2.5" fill="#16A34A" />
        </svg>
      );
    case "beverages":
      return (
        <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
          {/* Straw */}
          <line x1="102" y1="22" x2="90" y2="56" stroke="#EA580C" strokeWidth="4.5" strokeLinecap="round" />
          {/* Tall mango lassi / masala chai glass */}
          <ellipse cx="90" cy="100" rx="28" ry="6" fill="#7C2D12" opacity="0.16" />
          <path d="M64 38 L116 38 L108 98 L72 98 Z" fill="#FFFFFF" stroke="#FED7AA" strokeWidth="2.5" />
          <path d="M67 48 L113 48 L106 94 L74 94 Z" fill="#FDBA74" />
          <path d="M67 48 L113 48 L111 66 L69 66 Z" fill="#F97316" opacity="0.72" />
          {/* Foam crown */}
          <ellipse cx="90" cy="42" rx="24" ry="8" fill="#FFFBEB" />
          <ellipse cx="83" cy="39" rx="10" ry="5" fill="#FFFFFF" />
          <ellipse cx="97" cy="40" rx="9" ry="4.5" fill="#FFFFFF" />
          {/* Pistachio & saffron dots */}
          <circle cx="84" cy="39" r="2.2" fill="#22C55E" />
          <circle cx="94" cy="41" r="2" fill="#16A34A" />
          <circle cx="89" cy="43" r="1.8" fill="#F97316" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
          <ellipse cx="90" cy="74" rx="58" ry="22" fill="#FFFFFF" stroke="#FED7AA" strokeWidth="2.5" />
          <ellipse cx="90" cy="72" rx="44" ry="15" fill="#FFEDD5" />
          <circle cx="90" cy="64" r="20" fill="#F97316" />
          <circle cx="90" cy="62" r="14" fill="#FDBA74" />
          <ellipse cx="86" cy="58" rx="6" ry="3" transform="rotate(-18 86 58)" fill="#16A34A" />
          <ellipse cx="95" cy="60" rx="5.5" ry="2.8" transform="rotate(20 95 60)" fill="#22C55E" />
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
  const key = visual ?? resolveFoodVisual(cuisine, name, categories);
  const theme = VISUAL_THEMES[key];

  return (
    <div
      className={`relative overflow-hidden select-none flex items-center justify-center ${className}`}
      style={{
        background: `linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%)`,
      }}
    >
      {/* Subtle decorative rings */}
      <div
        className="absolute -top-8 -right-8 w-28 h-28 rounded-full opacity-20"
        style={{ background: theme.ring }}
      />
      <div
        className="absolute -bottom-10 -left-8 w-28 h-28 rounded-full opacity-15"
        style={{ background: "#FFFFFF" }}
      />
      <div className="relative w-full h-full flex items-center justify-center p-1">
        <FoodDishArtwork visual={key} />
      </div>
      {showTag && (
        <span
          className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded-full bg-white/85 backdrop-blur-sm text-[10px] font-extrabold uppercase tracking-wider shadow-sm"
          style={{ color: theme.accent }}
        >
          {cuisine || theme.tag}
        </span>
      )}
    </div>
  );
}
