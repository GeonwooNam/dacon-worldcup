import type { Metadata } from "next";
import { Archivo, Instrument_Sans, IBM_Plex_Mono } from "next/font/google";
import { ThemeToggle } from "@/components/ThemeToggle";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

const instrument = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Match Flow — 2022 월드컵 매치 센터",
  description:
    "StatsBomb 360 프리즈프레임으로 다시 보는 2022 카타르 월드컵 64경기. 구간을 끌면 모든 지표가 다시 계산된다.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: 아래 인라인 스크립트가 하이드레이션 전에
    // <html data-theme> 을 바꾸므로 서버/클라이언트 속성이 의도적으로 달라진다.
    <html
      lang="ko"
      suppressHydrationWarning
      className={`${archivo.variable} ${instrument.variable} ${plexMono.variable}`}
    >
      <body>
        {/* 저장된 테마를 본문 렌더 전에 적용해 깜빡임을 없앤다.
            App Router 에서 <head> 를 직접 쓰면 경고가 나므로 body 최상단에 둔다. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var u=new URLSearchParams(location.search).get('theme');" +
              "var t=u==='dark'||u==='light'?u:localStorage.getItem('mf-theme');" +
              "if(t)document.documentElement.dataset.theme=t}catch(e){}",
          }}
        />
        <div className="fixed right-3 top-2 z-40">
          <ThemeToggle />
        </div>
        {children}
      </body>
    </html>
  );
}
