/** 빌드 전 가드 — 개발 서버가 떠 있으면 빌드를 막는다.
 *
 *  `next build` 는 distDir 설정과 무관하게 `.next` 를 사용한다. 개발 서버가 같은
 *  디렉터리를 쓰고 있으므로, 동시에 돌리면 dev 의 청크 매니페스트가 프로덕션 산출물로
 *  덮여 브라우저가 CSS/JS 를 404 로 받는다. 화면이 스타일 없이 무너지는데 서버 로그에는
 *  아무 에러도 안 남아 원인을 찾기 어렵다. (실측: .next 파일 64개 → 307개로 교체됨)
 *
 *  우회가 필요하면 `npm run build:force`.
 */
import { execSync } from "node:child_process";

// CI(Vercel 등)에는 개발 서버가 있을 수 없다. pgrep 이 없는 이미지에서
// 빌드가 엉뚱하게 막히지 않도록 아예 건너뛴다.
if (process.env.CI || process.env.VERCEL) process.exit(0);

const running = (() => {
  try {
    return execSync("pgrep -f 'next dev' || true", { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
})();

if (running) {
  console.error(
    "\n개발 서버(next dev)가 실행 중이라 빌드를 중단합니다.\n" +
      "  두 명령이 .next 를 공유해서, 지금 빌드하면 개발 서버 화면이 깨집니다.\n\n" +
      "  먼저 개발 서버를 끄세요:  pkill -f 'next dev'\n" +
      "  그래도 강행하려면:        npm run build:force\n",
  );
  process.exit(1);
}
