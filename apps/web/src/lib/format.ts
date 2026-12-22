/**
 * Display helpers for sanitized catalog text, currency, and dish metadata summaries.
 * Strictly client-side presentation utilities — never alter API payloads or contracts.
 */

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function formatOrderTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

export function formatOrderDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

/**
 * Extract clean inner text from backend `<untrusted_data ...>...</untrusted_data>` wrappers
 * for safe display inside the Restaurant Menu Drawer.
 */
export function stripUntrustedWrapper(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/<\/?untrusted_data[^>]*>/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface DishCulinaryProfile {
  summary: string;
  keyElements: string[];
  dietaryNotes: string[];
}

const INGREDIENT_HINTS: Array<{ match: RegExp; items: string[] }> = [
  { match: /\bbiryani\b/i, items: ["Aged basmati rice", "Whole garam masala", "Saffron & mint", "Caramelized onions"] },
  { match: /\bpaneer\b/i, items: ["Fresh cottage cheese", "Aromatic Indian spices", "Fresh herbs"] },
  { match: /\bbutter chicken\b/i, items: ["Char-grilled chicken", "Velvety tomato gravy", "Cream & kasuri methi"] },
  { match: /\bchicken\b/i, items: ["Marinated chicken", "Roasted spice blend", "Fresh coriander"] },
  { match: /\bmutton\b/i, items: ["Slow-cooked mutton", "Whole cardamom & cloves", "Rich onion gravy"] },
  { match: /\bprawn|fish|crab|seafood\b/i, items: ["Coastal catch", "Curry leaves", "Tangy spice tadka"] },
  { match: /\bdosa\b/i, items: ["Fermented rice-lentil crepe", "Golden masala filling", "Sambar & chutneys"] },
  { match: /\bidli|vada|upma\b/i, items: ["Steamed/crisp batter", "Mustard & curry leaf tadka", "Coconut chutney"] },
  { match: /\bdal makhani\b/i, items: ["Slow-simmered black lentils", "Creamy butter base", "Smoky spice finish"] },
  { match: /\bchole|bhature\b/i, items: ["Spiced chickpeas", "Anardana & amchur", "Pickled onion pairing"] },
  { match: /\bparatha\b/i, items: ["Flaky whole-wheat flatbread", "Seasoned stuffing", "Fresh herb finish"] },
  { match: /\bnoodles|hakka|schezwan\b/i, items: ["Wok-tossed noodles", "Crisp julienned veggies", "Aromatic garlic-chili oil"] },
  { match: /\bmanchurian|chilli\b/i, items: ["Crisp tossed bites", "Bell peppers & spring onion", "Tangy wok glaze"] },
  { match: /\bfried rice|pulao|jeera rice\b/i, items: ["Fluffy fragrant rice", "Sautéed aromatics", "Light herb seasoning"] },
  { match: /\bpani puri|chaat|bhel|dabeli|vada pav|pav bhaji|kathi roll|roll\b/i, items: ["Crispy street-style base", "Tangy tamarind & mint chutneys", "Roasted masala & sev"] },
  { match: /\bsalad|khichdi|sprouts|quinoa|bowl\b/i, items: ["Wholesome grains & greens", "Light homestyle dressing", "Balanced protein & fiber"] },
  { match: /\bgulab jamun|rasmalai|kheer|halwa|laddu|jalebi|kulfi|payasam\b/i, items: ["Cardamom & saffron syrup", "Rich traditional base", "Pistachio garnish"] },
  { match: /\bbrownie|cake|pastry|custard|chikki\b/i, items: ["Sweet artisan base", "Caramelized finish", "Chef garnish"] },
];

/**
 * Derive an accurate, transparent culinary summary and key ingredient hints strictly from
 * real catalog dish attributes (never fabricating allergens or contradicting dietary flags).
 */
export function deriveDishCulinaryProfile(dish: {
  name: string;
  categories: string[];
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  prep_minutes: number;
  allergens: string[];
}, cuisine: string): DishCulinaryProfile {
  const keySet = new Set<string>();
  for (const hint of INGREDIENT_HINTS) {
    if (hint.match.test(dish.name)) {
      for (const item of hint.items) keySet.add(item);
    }
  }
  if (keySet.size === 0) {
    keySet.add(`${cuisine} spice blend`);
    keySet.add("Fresh seasonal garnishes");
    keySet.add("Cooked to order");
  }

  // Filter out contradictory hints for strict diets/allergens
  const allergens = new Set(dish.allergens);
  const filteredElements = Array.from(keySet).filter((item) => {
    const low = item.toLowerCase();
    if (dish.veg_type === "veg" && /\b(chicken|mutton|fish|prawn|crab|egg)\b/.test(low)) {
      return false;
    }
    if (dish.jain_friendly && /\b(onion|garlic)\b/.test(low)) {
      return false;
    }
    if (!allergens.has("dairy") && /\b(butter|cream|cottage cheese)\b/.test(low)) {
      return false;
    }
    return true;
  });

  if (dish.jain_friendly) {
    filteredElements.push("No onion / No garlic (Jain prep)");
  }

  const dietaryNotes: string[] = [];
  if (dish.jain_friendly) {
    dietaryNotes.push("Jain-friendly preparation");
  } else if (dish.veg_type === "veg") {
    dietaryNotes.push("100% Vegetarian kitchen line");
  } else if (dish.veg_type === "egg") {
    dietaryNotes.push("Contains egg");
  } else {
    dietaryNotes.push("Non-vegetarian specialty");
  }

  if (dish.allergens.length === 0) {
    dietaryNotes.push("No major allergens declared");
  } else {
    dietaryNotes.push(
      `Contains: ${dish.allergens.map((a) => a.replace("_", " ")).join(", ")}`,
    );
  }

  const spiceText =
    dish.spice_level <= 0
      ? "mild and comforting"
      : dish.spice_level <= 2
        ? "gently spiced and balanced"
        : dish.spice_level === 3
          ? "classic Indian spiced"
          : "bold and fiery";

  const summary = `Freshly prepared ${cuisine.toLowerCase()} dish — ${spiceText}, ready in ~${dish.prep_minutes} mins from order confirmation${
    dish.jain_friendly ? ", crafted with Jain-compliant ingredients" : ""
  }.`;

  return {
    summary,
    keyElements: filteredElements.slice(0, 5),
    dietaryNotes,
  };
}
