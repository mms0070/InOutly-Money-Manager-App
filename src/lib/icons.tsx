import {
  Airplane,
  ArrowsLeftRight,
  Baby,
  Bank,
  Barbell,
  Bicycle,
  BookOpen,
  Briefcase,
  Bus,
  Car,
  Coffee,
  Coins,
  CreditCard,
  DeviceMobile,
  DotsThreeOutline,
  Drop,
  Flame,
  ForkKnife,
  GameController,
  GasPump,
  Gift,
  GraduationCap,
  HandCoins,
  HandHeart,
  Heartbeat,
  House,
  Key,
  Lightning,
  Medal,
  Money,
  PawPrint,
  PiggyBank,
  Pill,
  Plant,
  Receipt,
  Scales,
  ShoppingBag,
  ShoppingCart,
  Sparkle,
  Storefront,
  TShirt,
  Television,
  TrendUp,
  Users,
  UsersThree,
  Wallet,
  WifiHigh,
  Wrench,
  type Icon,
} from '@phosphor-icons/react';

/** Every icon a category or account may use. Keys are stored in the database. */
export const ICONS: Record<string, Icon> = {
  food: ForkKnife,
  groceries: ShoppingCart,
  household: House,
  transport: Car,
  bus: Bus,
  fuel: GasPump,
  bills: Lightning,
  internet: WifiHigh,
  water: Drop,
  gas: Flame,
  rent: Key,
  shopping: ShoppingBag,
  clothes: TShirt,
  health: Heartbeat,
  medicine: Pill,
  fitness: Barbell,
  education: GraduationCap,
  books: BookOpen,
  family: UsersThree,
  social: Users,
  gift: Gift,
  charity: HandHeart,
  travel: Airplane,
  kids: Baby,
  pets: PawPrint,
  coffee: Coffee,
  entertainment: Television,
  games: GameController,
  repair: Wrench,
  bike: Bicycle,
  plant: Plant,
  receipt: Receipt,
  beauty: Sparkle,
  salary: Briefcase,
  business: Storefront,
  bonus: Medal,
  allowance: HandCoins,
  profit: TrendUp,
  savings: PiggyBank,
  coins: Coins,
  other: DotsThreeOutline,
  cash: Money,
  bank: Bank,
  wallet: Wallet,
  mobile: DeviceMobile,
  card: CreditCard,
  transfer: ArrowsLeftRight,
  adjustment: Scales,
};

export const CATEGORY_ICON_KEYS = Object.keys(ICONS).filter(
  (k) => !['cash', 'bank', 'wallet', 'mobile', 'card', 'transfer', 'adjustment'].includes(k),
);

export function iconFor(key: string | undefined): Icon {
  return (key && ICONS[key]) || DotsThreeOutline;
}

/** Picks a sensible icon from a free-text category name (used by importers). */
export function guessIcon(name: string): string {
  const n = name.toLowerCase();
  const rules: [RegExp, string][] = [
    [/food|meal|restaurant|dining|lunch|dinner/, 'food'],
    [/grocer|kiryana|ration/, 'groceries'],
    [/house|home|household|furniture/, 'household'],
    [/transport|taxi|uber|careem|rickshaw/, 'transport'],
    [/fuel|petrol|diesel/, 'fuel'],
    [/bill|electric|utility/, 'bills'],
    [/internet|wifi|mobile package/, 'internet'],
    [/rent/, 'rent'],
    [/shop/, 'shopping'],
    [/cloth|apparel|dress/, 'clothes'],
    [/health|medical|doctor|hospital|test/, 'health'],
    [/medicine|pharma|tablet/, 'medicine'],
    [/gym|fitness|sport/, 'fitness'],
    [/educat|school|universit|college|fee/, 'education'],
    [/family|parents/, 'family'],
    [/social|friend/, 'social'],
    [/gift|masjid|donation|charity|sadqa|zakat/, 'gift'],
    [/travel|trip|flight/, 'travel'],
    [/beauty|salon/, 'beauty'],
    [/salary|wage|pay/, 'salary'],
    [/business|sale/, 'business'],
    [/bonus|reward/, 'bonus'],
    [/allowance|pocket/, 'allowance'],
    [/profit|interest|return|dividend/, 'profit'],
    [/saving/, 'savings'],
    [/petty|cash/, 'coins'],
    [/pet/, 'pets'],
  ];
  for (const [re, key] of rules) if (re.test(n)) return key;
  return 'other';
}

/** Category/account tint colours. Mid-tone values that read well in both themes. */
export const PALETTE = [
  '#E2B85C', // gold
  '#F08A6B', // coral
  '#E36C8C', // rose
  '#B884E8', // violet
  '#7C9CF2', // blue
  '#4FB8C9', // teal
  '#4CC38A', // green
  '#A3C45A', // olive
  '#F2A64B', // amber
  '#9A9488', // stone
];
