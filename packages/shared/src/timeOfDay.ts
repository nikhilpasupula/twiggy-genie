export interface TimeOfDaySlot {
  slot: "breakfast" | "lunch" | "snacks" | "dinner" | "late_night";
  label: string;
  label_hinglish: string;
  hour_ist: number;
  suggested_queries: string[];
  preferred_cuisines: string[];
  prefer_late_night: boolean;
}

export function getHourInIST(now: Date = new Date()): number {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: false,
  });
  const part = formatter.formatToParts(now).find((p) => p.type === "hour")?.value ?? "12";
  return Number(part) % 24;
}

export function getTimeOfDayContext(now: Date = new Date()): TimeOfDaySlot {
  const hour = getHourInIST(now);

  if (hour >= 6 && hour < 11) {
    return {
      slot: "breakfast",
      label: "Breakfast",
      label_hinglish: "Nashta time!",
      hour_ist: hour,
      suggested_queries: ["dosa", "idli", "paratha", "upma"],
      preferred_cuisines: ["South Indian", "Healthy", "North Indian"],
      prefer_late_night: false,
    };
  }
  if (hour >= 11 && hour < 16) {
    return {
      slot: "lunch",
      label: "Lunch",
      label_hinglish: "Lunch ke liye kuch badhiya?",
      hour_ist: hour,
      suggested_queries: ["biryani", "thali", "dal makhani", "salad"],
      preferred_cuisines: ["Biryani", "North Indian", "South Indian", "Healthy"],
      prefer_late_night: false,
    };
  }
  if (hour >= 16 && hour < 19) {
    return {
      slot: "snacks",
      label: "Chai-time Snacks",
      label_hinglish: "Chai ke saath snacks!",
      hour_ist: hour,
      suggested_queries: ["chaat", "vada pav", "pani puri", "dessert"],
      preferred_cuisines: ["Street Food", "Desserts", "Chinese"],
      prefer_late_night: false,
    };
  }
  if (hour >= 19 && hour < 23) {
    return {
      slot: "dinner",
      label: "Dinner",
      label_hinglish: "Dinner mein kya mangwaayein?",
      hour_ist: hour,
      suggested_queries: ["biryani", "paneer", "noodles", "curry"],
      preferred_cuisines: ["North Indian", "Biryani", "Seafood", "Chinese"],
      prefer_late_night: false,
    };
  }
  return {
    slot: "late_night",
    label: "Late-Night Cravings",
    label_hinglish: "Raat ki bhookh!",
    hour_ist: hour,
    suggested_queries: ["kathi roll", "fried rice", "brownie", "biryani"],
    preferred_cuisines: ["Street Food", "Chinese", "Desserts", "Biryani"],
    prefer_late_night: true,
  };
}
