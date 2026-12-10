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
import type { LucideIcon } from 'lucide-react';

/** Static icon registry (tree-shakeable; avoids importing all of lucide). Keys = lucide PascalCase names, plus aliases. */
export const ICONS: Record<string, LucideIcon> = {
  Baby, BadgeDollarSign, Banknote, Bell, Bitcoin, Book, Briefcase, Building, Calendar, Camera, Car, Cat, Clock, Cloud, CloudRain,
  Coffee, CreditCard, Dog, DollarSign, Droplets, Dumbbell, Film, Flame, Gamepad2, Gift, GraduationCap, Headphones, Heart, Home,
  Landmark, Laptop, Lightbulb, MapPin, Moon, Music, Navigation, Palette, PiggyBank, Pill, Pizza, Plane, Receipt, Search, Settings,
  Shirt, ShoppingBag, ShoppingCart, Smartphone, Snowflake, Star, Sun, Tag, Target, Timer, TreePine, TrendingUp, Tv, Utensils, Wallet,
  Wind, Wrench, Zap, HandCoins, ArrowLeftRight, MoreHorizontal, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, Check, X, Plus, Minus,
  XCircle, Info, AlertTriangle, AlertCircle, CheckCircle2, Inbox, Repeat, RefreshCw, Filter, SlidersHorizontal, ArrowUp, ArrowDown, ArrowUpRight,
  ArrowDownRight, ArrowDownLeft, ArrowUpLeft, Trash2, Pencil, Copy, Share, Lock, Unlock, Eye, EyeOff, User, Users, Wifi, WifiOff,
  BarChart3, PieChart, Sparkles, Bot, CircleHelp, Circle, Folder, Link, Fingerprint, ScanFace, KeyRound, LogOut, CalendarDays, Hash, ListFilter,
  Upload, Download, Ellipsis, MoreVertical, Smile, FileText, Percent, Coins, Scale, Shield, ShieldCheck, LineChart: LineChartIcon,
  Bank, HelpCircle: CircleHelp, Edit: Pencil, Trash: Trash2, Loader: RefreshCw, Sync: RefreshCw,
};
export type IconName = keyof typeof ICONS | (string & {});
