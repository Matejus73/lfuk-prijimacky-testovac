import type { CSSProperties } from 'react';
import {
  AlertTriangle,
  ArrowDown10,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowUp01,
  Ban,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDot,
  CircleQuestionMark,
  ClipboardCheck,
  Clock,
  Copy,
  Database,
  Gauge,
  GraduationCap,
  Home,
  Image,
  Library,
  ListChecks,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  PanelLeft,
  PanelRight,
  Pencil,
  PencilLine,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  SquarePen,
  Stethoscope,
  Sun,
  Timer,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from 'lucide-react';

interface IconProps {
  className?: string;
  strokeWidth?: number;
}

const iconStyle = (strokeWidth?: number): CSSProperties | undefined =>
  strokeWidth !== undefined && strokeWidth !== 2
    ? ({ '--icon-stroke-scale': strokeWidth / 2 } as CSSProperties)
    : undefined;

export function HomeIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Home
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function SchoolIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <GraduationCap
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function LearnIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <BookOpen
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function LibraryIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Library
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function AskIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`lucide ${className}`}
      style={iconStyle(strokeWidth)}
    >
      <path d="M8.5 8.7a3.5 3.5 0 0 1 7 0c0 2.3-3.5 2.95-3.5 5.3" />
      <path d="M12 18.8h.01" />
    </svg>
  );
}

export function ChevronRightIcon({ className = 'h-4 w-4', strokeWidth = 2.25 }: IconProps) {
  return (
    <ChevronRight
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function CopyIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Copy
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function SettingsIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Settings
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

interface BookmarkIconProps extends IconProps {
  filled?: boolean;
}

export function BookmarkIcon({
  className = 'h-4 w-4',
  strokeWidth = 2,
  filled = false,
}: BookmarkIconProps) {
  return (
    <Bookmark
      aria-hidden="true"
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

interface BookmarkRibbonIconProps {
  hollow?: boolean;
  className?: string;
}

export function BookmarkRibbonIcon({
  hollow = false,
  className = 'h-[15px] w-[11px]',
}: BookmarkRibbonIconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 16" className={className} fill="none">
      {hollow ? (
        <path
          d="M1.5 0V14.25L6 10.75L10.5 14.25V0"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinejoin="round"
          strokeLinecap="butt"
        />
      ) : (
        <path d="M1 0H11V15L6 11.1L1 15V0Z" fill="currentColor" />
      )}
    </svg>
  );
}

export function CircleHelpIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <CircleQuestionMark
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function AlmostIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2.25 }: IconProps) {
  return (
    <CircleDot
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function EditIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <PencilLine
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function NotesIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <SquarePen
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ModifiedIcon({ className = 'h-3 w-3', strokeWidth = 2.25 }: IconProps) {
  return (
    <Pencil
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ChevronDownIcon({ className = 'h-4 w-4', strokeWidth = 2.25 }: IconProps) {
  return (
    <ChevronDown
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ArrowLeftIcon({ className = 'h-5 w-5', strokeWidth = 2 }: IconProps) {
  return (
    <ArrowLeft
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ArrowRightIcon({ className = 'h-5 w-5', strokeWidth = 2 }: IconProps) {
  return (
    <ArrowRight
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ArrowUpRightIcon({ className = 'h-5 w-5', strokeWidth = 2 }: IconProps) {
  return (
    <ArrowUpRight
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function CheckIcon({ className = 'h-3 w-3', strokeWidth = 3.25 }: IconProps) {
  return (
    <Check
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function CloseIcon({ className = 'h-3 w-3', strokeWidth = 3.25 }: IconProps) {
  return (
    <X
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function PlusIcon({ className = 'h-4 w-4', strokeWidth = 2.25 }: IconProps) {
  return (
    <Plus
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function MinusIcon({ className = 'h-4 w-4', strokeWidth = 2.25 }: IconProps) {
  return (
    <Minus
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ImagePlaceholderIcon({ className = 'h-5 w-5', strokeWidth = 1.8 }: IconProps) {
  return (
    <Image
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function SearchIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Search
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function SortAscendingIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <ArrowUp01
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function SortDescendingIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <ArrowDown10
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function SortLeastKnownIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <TrendingDown
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function SortBestKnownIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <TrendingUp
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function AnsweredIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <ListChecks
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function MasteryIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <Gauge
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ReviseIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <Repeat
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function RandomIcon({ className = 'h-3.5 w-3.5', strokeWidth = 1.65 }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`lucide ${className}`}
      style={iconStyle(strokeWidth)}
    >
      <path d="M12 2.75 20 7.25v9.5l-8 4.5-8-4.5v-9.5Z" />
      <path d="M4 7.25 12 11.75l8-4.5" />
      <path d="M12 11.75v9.5" />
      <circle cx="12" cy="7.25" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="6.7" cy="12" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="9.4" cy="16.4" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="14.2" cy="16.75" r="1" fill="currentColor" stroke="none" />
      <circle cx="16" cy="14.25" r="1" fill="currentColor" stroke="none" />
      <circle cx="17.8" cy="11.75" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SlidersIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <SlidersHorizontal
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ResetIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <RotateCcw
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function PanelLeftIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <PanelLeft
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function PanelRightIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <PanelRight
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function TimerIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Timer
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ClockIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Clock
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ClipboardCheckIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <ClipboardCheck
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function TestIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <ClipboardCheck
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function QuickIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <Zap
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function TrophyIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <Trophy
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function TrashIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <Trash2
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function AlertTriangleIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <AlertTriangle
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function BanIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Ban
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function PlayIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Play
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function SunIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <Sun
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function MoonIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <Moon
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function SparklesIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <Sparkles
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function DatabaseIcon({ className = 'h-3.5 w-3.5', strokeWidth = 2 }: IconProps) {
  return (
    <Database
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ShoppingBagIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <ShoppingBag
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function StethoscopeIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Stethoscope
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function ExpandIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Maximize2
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}

export function CollapseIcon({ className = 'h-4 w-4', strokeWidth = 2 }: IconProps) {
  return (
    <Minimize2
      aria-hidden="true"
      className={className}
      strokeWidth={strokeWidth}
      style={iconStyle(strokeWidth)}
    />
  );
}
