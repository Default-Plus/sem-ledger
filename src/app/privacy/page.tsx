import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "개인정보처리방침 — Sem",
  description: "Sem (sem-ledger) 개인 가계부 PWA 개인정보처리방침",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12 text-[var(--sem-text)]">
      <div className="mb-8 flex items-center justify-between border-b border-[var(--sem-border)] pb-5">
        <div>
          <p className="text-xs font-semibold text-[var(--sem-muted)]">
            Sem (sem-ledger)
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            개인정보처리방침
          </h1>
        </div>
        <Link
          href="/"
          className="rounded-xl border border-[var(--sem-border)] bg-[var(--sem-card)] px-3.5 py-2 text-xs font-semibold text-[var(--sem-text)] transition-colors hover:bg-[var(--sem-sub)]"
        >
          앱으로 돌아가기
        </Link>
      </div>

      <div className="space-y-6 text-sm leading-relaxed text-[var(--sem-text)]">
        <section className="space-y-2">
          <h2 className="text-base font-bold">1. 데이터 저장 원칙 (Local-First)</h2>
          <p className="text-[var(--sem-muted)]">
            Sem은 별도의 중앙 데이터베이스 서버에 사용자의 가계부 거래 내역을
            저장하거나 수집하지 않습니다. 모든 거래 내역, 예산, 커스텀 카테고리,
            고정비 설정은 기본적으로 사용자 기기의 브라우저 저장소(IndexedDB)에만
            저장됩니다.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold">
            2. Google Drive API 사용 및 권한 범위
          </h2>
          <p className="text-[var(--sem-muted)]">
            사용자가 선택적으로 Google Drive 동기화를 연결하는 경우, Sem은 오직
            비민감 범위인{" "}
            <code className="rounded bg-[var(--sem-sub)] px-1.5 py-0.5 font-mono text-xs text-[var(--sem-text)]">
              https://www.googleapis.com/auth/drive.appdata
            </code>{" "}
            권한만 요청합니다.
          </p>
          <ul className="list-disc space-y-1 pl-5 text-[var(--sem-muted)]">
            <li>
              사용자 본인 Google Drive의 앱 전용 숨김 폴더(appDataFolder) 내{" "}
              <code className="font-mono text-xs">sem-ledger-sync.json</code>{" "}
              파일만 읽고 쓰며, 드라이브의 다른 일반 파일에는 접근하지 않습니다.
            </li>
            <li>
              로그인 유지(자동 갱신)를 위한 Refresh Token은 외부 DB가 아닌
              사용자 브라우저의 암호화된(AES-256-GCM) HttpOnly 쿠키에만
              보관되며, 연결 해제 시 즉시 폐기 및 삭제됩니다.
            </li>
            <li>
              Google API로부터 수신한 정보의 사용 및 타 앱 전송은 Google API
              서비스 사용자 데이터 정책(제한적 사용 요구사항 포함)을 준수합니다.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold">3. 제3자 제공 및 데이터 삭제</h2>
          <p className="text-[var(--sem-muted)]">
            Sem은 사용자의 금융 데이터를 제3자에게 판매, 공유, 광고 목적으로
            제공하지 않습니다. 사용자는 앱 내{" "}
            <strong className="text-[var(--sem-text)]">
              설정 → 연결 해제 / 전체 초기화
            </strong>{" "}
            기능을 통해 언제든지 로컬 데이터와 동기화 연결을 즉시 삭제할 수
            있습니다.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold">4. 문의</h2>
          <p className="text-[var(--sem-muted)]">
            개인정보처리방침 관련 문의:{" "}
            <a
              href="mailto:default_plus@naver.com"
              className="font-medium text-[var(--sem-accent-text)] underline"
            >
              default_plus@naver.com
            </a>
          </p>
          <p className="pt-2 text-xs text-[var(--sem-muted)]">
            시행일: 2026년 12월 31일
          </p>
        </section>
      </div>
    </main>
  );
}
