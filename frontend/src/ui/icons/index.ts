import {
  Baby, BadgeDollarSign, Banknote, Bell, Bitcoin, Book, Briefcase, Building, Calendar, Camera, Car, Cat, Clock, Cloud, CloudRain,
  Coffee, CreditCard, Dog, DollarSign, Droplets, Dumbbell, Film, Flame, Gamepad2, Gift, GraduationCap, Headphones, Heart, Home,
  Landmark, Laptop, Lightbulb, MapPin, Moon, Music, Navigation, Palette, PiggyBank, Pill, Pizza, Plane, Receipt, Search, Settings,
  Shirt, ShoppingBag, ShoppingCart, Smartphone, Snowflake, Star, Sun, Tag, Target, Timer, TreePine, TrendingUp, Tv, Utensils, Wallet,
  Wind, Wrench, Zap, HandCoins, ArrowLeftRight, MoreHorizontal, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, Check, X, Plus, Minus,
  XCircle, Info, AlertTriangle, AlertCircle, CheckCircle2, Inbox, Repeat, RefreshCw, Filter, SlidersHorizontal, ArrowUp, ArrowDown, ArrowUpRight,
  ArrowDownRight, ArrowDownLeft, ArrowUpLeft, Trash2, Pencil, Copy, Share, Lock, Unlock, Eye, EyeOff, User, Users, Wifi, WifiOff,
  BarChart3, PieChart, LineChart as LineChartIcon, Sparkles, Bot, Landmark as Bank, CircleHelp, Circle, Folder, Link, Fingerprint, ScanFace, KeyRound, LogOut,
  CalendarDays, Hash, ListFilter, Upload, Download, Ellipsis, MoreVertical, Smile, FileText, Percent, Coins, Scale, Shield, ShieldCheck,
} from 'lucide-react';
import { AppLogo, Wallet as WalletC, Home as HomeC, ShoppingCart as CartC, ShoppingBag as BagC, Car as CarC, Utensils as UtensilsC, Receipt as ReceiptC, PiggyBank as PiggyC, Plane as PlaneC, Banknote as BanknoteC, Sync as SyncC, TabToday, TabMoves, TabWealth, TabInsights, TabMore, type IconComponent } from './custom';

/** Static icon registry (tree-shakeable; avoids importing all of lucide). Keys = lucide PascalCase names, plus aliases. */
const LUCIDE: Record<string, IconComponent> = {
  Baby, BadgeDollarSign, Banknote, Bell, Bitcoin, Book, Briefcase, Building, Calendar, Camera, Car, Cat, Clock, Cloud, CloudRain,
  Coffee, CreditCard, Dog, DollarSign, Droplets, Dumbbell, Film, Flame, Gamepad2, Gift, GraduationCap, Headphones, Heart, Home,
  Landmark, Laptop, Lightbulb, MapPin, Moon, Music, Navigation, Palette, PiggyBank, Pill, Pizza, Plane, Receipt, Search, Settings,
  Shirt, ShoppingBag, ShoppingCart, Smartphone, Snowflake, Star, Sun, Tag, Target, Timer, TreePine, TrendingUp, Tv, Utensils, Wallet,
  Wind, Wrench, Zap, HandCoins, ArrowLeftRight, MoreHorizontal, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, Check, X, Plus, Minus,
  XCircle, Info, AlertTriangle, AlertCircle, CheckCircle2, Inbox, Repeat, RefreshCw, Filter, SlidersHorizontal, ArrowUp, ArrowDown, ArrowUpRight,
  ArrowDownRight, ArrowDownLeft, ArrowUpLeft, Trash2, Pencil, Copy, Share, Lock, Unlock, Eye, EyeOff, User, Users, Wifi, WifiOff,
  BarChart3, PieChart, Sparkles, Bot, CircleHelp, Circle, Folder, Link, Fingerprint, ScanFace, KeyRound, LogOut, CalendarDays, Hash, ListFilter,
  Upload, Download, Ellipsis, MoreVertical, Smile, FileText, Percent, Coins, Scale, Shield, ShieldCheck, LineChart: LineChartIcon,
  Bank, HelpCircle: CircleHelp, Edit: Pencil, Trash: Trash2, Loader: RefreshCw,
};

/** Custom set overrides the generic lucide glyphs of the same name (main categories, accounts, sync) + app/tab icons. */
export const ICONS: Record<string, IconComponent> = {
  ...LUCIDE,
  Wallet: WalletC, Home: HomeC, ShoppingCart: CartC, ShoppingBag: BagC, Car: CarC, Utensils: UtensilsC, Receipt: ReceiptC, PiggyBank: PiggyC, Plane: PlaneC, Banknote: BanknoteC,
  Sync: SyncC, AppLogo, TabToday, TabMoves, TabWealth, TabInsights, TabMore,
};
export type IconName = keyof typeof ICONS | (string & {});
