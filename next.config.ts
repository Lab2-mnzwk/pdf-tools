import type { NextConfig } from "next";

// クリックジャッキング・MIMEスニッフィング等の基本的なブラウザ側対策。
// 本アプリはサーバー側でユーザー入力を処理しない（PDF加工は全てブラウザ内で完結）ため、
// ここで塞ぐのは「このサイトが悪用される」経路ではなく「このサイトの見た目を悪用される」経路（例:
// 他サイトに埋め込んで偽のクリックを誘う）が中心。
const securityHeaders = [
  // 他サイトの<iframe>に埋め込ませない（クリックジャッキング対策）
  { key: "X-Frame-Options", value: "DENY" },
  // レスポンスのMIMEタイプをブラウザに勝手に推測させない
  { key: "X-Content-Type-Options", value: "nosniff" },
  // 他サイトへ遷移する際にURL（クエリ等）を渡しすぎない
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // カメラ・位置情報等、使っていない強力な機能を明示的に無効化
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
