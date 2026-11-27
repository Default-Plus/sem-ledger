import type { CategoryId, CategoryMeta, TransactionType } from "@/types/ledger";

export const FALLBACK_EXPENSE_CATEGORY_ID = "etc_expense";
export const FALLBACK_INCOME_CATEGORY_ID = "etc_income";

export const CATEGORY_COLOR_PALETTE = [
  "#F97316", // Orange
  "#D97706", // Amber
  "#3B82F6", // Cobalt Blue
  "#6366F1", // Indigo
  "#8B5CF6", // Violet
  "#EC4899", // Pink
  "#F43F5E", // Rose
  "#06B6D4", // Cyan
  "#14B8A6", // Teal
  "#10B981", // Emerald
  "#0EA5E9", // Sky
  "#64748B", // Slate
] as const;

export const DEFAULT_CATEGORIES: CategoryMeta[] = [
  {
    id: "food",
    label: "식비",
    shortLabel: "식비",
    type: "expense",
    color: "#F97316",
    keywords: [
      "점심",
      "저녁",
      "아침",
      "식사",
      "밥",
      "학식",
      "초밥",
      "스시",
      "국밥",
      "라멘",
      "제육",
      "돈까스",
      "치킨",
      "피자",
      "버거",
      "맥도날드",
      "버거킹",
      "서브웨이",
      "김밥",
      "분식",
      "떡볶이",
      "마라탕",
      "삼겹살",
      "고기",
      "배민",
      "배달",
      "쿠팡이츠",
      "요기요",
      "도시락",
      "샐러드",
      "식당",
      "맛집",
      "야식",
    ],
  },
  {
    id: "cafe",
    label: "카페·간식",
    shortLabel: "카페",
    type: "expense",
    color: "#D97706",
    keywords: [
      "카페",
      "커피",
      "아아",
      "라떼",
      "아메리카노",
      "에스프레소",
      "투썸",
      "투썸플레이스",
      "스타벅스",
      "스벅",
      "메가커피",
      "메가",
      "컴포즈",
      "빽다방",
      "이디야",
      "할리스",
      "폴바셋",
      "공차",
      "디저트",
      "케이크",
      "빵",
      "베이커리",
      "파리바게뜨",
      "뚜레쥬르",
      "간식",
      "아이스크림",
      "음료",
      "베라",
      "배스킨라빈스",
    ],
  },
  {
    id: "transport",
    label: "교통",
    shortLabel: "교통",
    type: "expense",
    color: "#3B82F6",
    keywords: [
      "교통",
      "교통비",
      "지하철",
      "전철",
      "버스",
      "택시",
      "카카오택시",
      "카카오T",
      "티머니",
      "기후동행",
      "기후동행카드",
      "K패스",
      "통학",
      "KTX",
      "기차",
      "고속버스",
      "주유",
      "주차",
      "따릉이",
      "킥보드",
    ],
  },
  {
    id: "shopping",
    label: "쇼핑·패션",
    shortLabel: "쇼핑",
    type: "expense",
    color: "#8B5CF6",
    keywords: [
      "쇼핑",
      "옷",
      "패션",
      "무신사",
      "29CM",
      "지그재그",
      "크림",
      "KREAM",
      "나이키",
      "아디다스",
      "유니클로",
      "자라",
      "신발",
      "자켓",
      "바지",
      "가방",
      "백팩",
      "키링",
      "쿠팡",
      "네이버쇼핑",
      "알리",
      "전자기기",
      "키보드",
      "마우스",
      "케이블",
      "액세서리",
    ],
  },
  {
    id: "leisure",
    label: "문화·취미",
    shortLabel: "취미",
    type: "expense",
    color: "#EC4899",
    keywords: [
      "영화",
      "CGV",
      "메가박스",
      "롯데시네마",
      "게임",
      "스팀",
      "Steam",
      "피시방",
      "PC방",
      "만화",
      "책",
      "도서",
      "교보문고",
      "알라딘",
      "예스24",
      "전시",
      "공연",
      "콘서트",
      "노래방",
      "볼링",
      "헬스",
      "운동",
      "기타",
      "피규어",
      "취미",
      "칵테일",
    ],
  },
  {
    id: "subscription",
    label: "구독·툴",
    shortLabel: "구독",
    type: "expense",
    color: "#06B6D4",
    keywords: [
      "구독",
      "넷플릭스",
      "유튜브",
      "유튜브프리미엄",
      "스포티파이",
      "멜론",
      "티빙",
      "웨이브",
      "쿠팡와우",
      "네이버플러스",
      "GPT",
      "ChatGPT",
      "OpenAI",
      "Claude",
      "Gemini",
      "Cursor",
      "GitHub",
      "Vercel",
      "AWS",
      "클라우드",
      "iCloud",
      "구글원",
      "노션",
      "피그마",
      "어도비",
      "API",
      "도메인",
      "서버",
    ],
  },
  {
    id: "social",
    label: "모임·데이트",
    shortLabel: "모임",
    type: "expense",
    color: "#F43F5E",
    keywords: [
      "데이트",
      "모임",
      "약속",
      "선물",
      "기념일",
      "꽃",
      "회식",
      "술",
      "맥주",
      "소주",
      "이자카야",
      "호프",
      "펍",
      "더치페이",
      "정산",
      "경조사",
      "축의금",
    ],
  },
  {
    id: "living",
    label: "생활·고정비",
    shortLabel: "생활",
    type: "expense",
    color: "#64748B",
    keywords: [
      "편의점",
      "GS25",
      "CU",
      "세븐일레븐",
      "이마트24",
      "마트",
      "다이소",
      "올리브영",
      "미용실",
      "이발",
      "커트",
      "세탁",
      "빨래",
      "통신비",
      "핸드폰",
      "휴대폰",
      "요금",
      "인터넷",
      "월세",
      "관리비",
      "공과금",
      "병원",
      "약국",
      "치과",
      "생필품",
      "생활",
    ],
  },
  {
    id: FALLBACK_EXPENSE_CATEGORY_ID,
    label: "기타 지출",
    shortLabel: "기타",
    type: "expense",
    color: "#71717A",
    keywords: ["기타", "수수료", "이체"],
    isSystemFallback: true,
  },
  {
    id: "parttime",
    label: "알바·급여",
    shortLabel: "알바",
    type: "income",
    color: "#10B981",
    keywords: [
      "알바",
      "아르바이트",
      "주말알바",
      "시급",
      "주급",
      "월급",
      "급여",
      "인턴",
      "봉급",
      "수당",
    ],
  },
  {
    id: "freelance",
    label: "프리랜서·외주",
    shortLabel: "외주",
    type: "income",
    color: "#14B8A6",
    keywords: [
      "크몽",
      "프리랜서",
      "외주",
      "과외",
      "멘토링",
      "강의",
      "작업비",
      "디자인비",
      "개발비",
      "프로젝트",
    ],
  },
  {
    id: "allowance",
    label: "용돈·지원",
    shortLabel: "용돈",
    type: "income",
    color: "#0EA5E9",
    keywords: ["용돈", "장학금", "지원금", "환급", "페이백", "캐시백", "이자", "배당"],
  },
  {
    id: FALLBACK_INCOME_CATEGORY_ID,
    label: "기타 수입",
    shortLabel: "기타",
    type: "income",
    color: "#6366F1",
    keywords: ["수입", "입금", "중고", "당근", "당근마켓", "판매"],
    isSystemFallback: true,
  },
];

export function ensureFallbackCategories(
  categories: CategoryMeta[]
): CategoryMeta[] {
  const result = [...categories];
  const hasExpenseFallback = result.some(
    (c) => c.id === FALLBACK_EXPENSE_CATEGORY_ID
  );
  const hasIncomeFallback = result.some(
    (c) => c.id === FALLBACK_INCOME_CATEGORY_ID
  );

  if (!hasExpenseFallback) {
    const def = DEFAULT_CATEGORIES.find(
      (c) => c.id === FALLBACK_EXPENSE_CATEGORY_ID
    )!;
    result.push({ ...def });
  }
  if (!hasIncomeFallback) {
    const def = DEFAULT_CATEGORIES.find(
      (c) => c.id === FALLBACK_INCOME_CATEGORY_ID
    )!;
    result.push({ ...def });
  }
  return result;
}

export function getCategoriesByType(
  categories: CategoryMeta[],
  type: TransactionType
): CategoryMeta[] {
  return categories.filter((c) => c.type === type);
}

export function getDefaultCategory(type: TransactionType): CategoryId {
  return type === "expense"
    ? FALLBACK_EXPENSE_CATEGORY_ID
    : FALLBACK_INCOME_CATEGORY_ID;
}

export function resolveCategory(
  categories: CategoryMeta[],
  id: CategoryId,
  fallbackType: TransactionType = "expense"
): CategoryMeta {
  const found = categories.find((c) => c.id === id);
  if (found) return found;

  const fallbackId = getDefaultCategory(fallbackType);
  const fallback =
    categories.find((c) => c.id === fallbackId) ??
    DEFAULT_CATEGORIES.find((c) => c.id === fallbackId)!;
  return fallback;
}

export function deriveShortLabel(label: string): string {
  const cleaned = label.replace(/[\s·/,-]+/g, "").trim();
  return cleaned.slice(0, 2) || "기타";
}

export function createCustomCategory(input: {
  label: string;
  shortLabel?: string;
  type: TransactionType;
  color: string;
  keywords: string[];
}): CategoryMeta {
  const label = input.label.trim();
  const shortLabel = input.shortLabel?.trim() || deriveShortLabel(label);
  const id = `cat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    label,
    shortLabel,
    type: input.type,
    color: input.color,
    keywords: input.keywords
      .map((k) => k.trim())
      .filter(Boolean),
  };
}

export function getCategoryBadgeStyle(color: string): {
  backgroundColor: string;
  color: string;
} {
  return {
    backgroundColor: `${color}1F`,
    color,
  };
}
