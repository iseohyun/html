const { execFileSync } = require('child_process');
const { defineConfig, devices } = require('@playwright/test');

// 시험 서버 포트 — 여러 방이 동시에 돌려도 서버를 같이 쓰지 않게 실행마다 따로 잡는다
// (.agents/rules/concurrent_work.md 6장).
// - PW_PORT를 주면 그 포트, 없으면 20000~39999에서 빈 포트를 하나 고른다
//   (49152~의 동적 포트는 나가는 연결이 수시로 잡으므로 피한다).
// - 워커는 이 파일을 다시 읽으므로, 고른 값을 process.env.PW_PORT에 남겨 같은 포트를 쓰게 한다.
if (!process.env.PW_PORT) {
  const probe = `
    const net = require('net');
    const tryPort = left => {
      const port = 20000 + Math.floor(Math.random() * 20000);
      const server = net.createServer();
      server.once('error', () => (left > 1 ? tryPort(left - 1) : process.exit(1)));
      server.listen(port, () => server.close(() => process.stdout.write(String(port))));
    };
    tryPort(30);`;
  process.env.PW_PORT = execFileSync(process.execPath, ['-e', probe], { encoding: 'utf8' }).trim();
}
const PORT = Number(process.env.PW_PORT);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error(`PW_PORT는 1~65535의 포트 번호여야 합니다: ${process.env.PW_PORT}`);
}

module.exports = defineConfig({
  testDir: './tests',
  // 결과 폴더도 실행(포트)마다 따로 — 시작할 때 지우는 것이 다른 실행의 결과에 닿지 않게
  outputDir: `./test-results/port-${PORT}`,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 800 }
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    }
  ],
  webServer: {
    command: `npx http-server . -p ${PORT} -c-1`,
    port: PORT,
    // 떠 있는 서버는 PW_REUSE_SERVER=1일 때만 같이 쓴다. 아니면 이미 쓰는 포트에서 곧바로 멈춘다.
    reuseExistingServer: process.env.PW_REUSE_SERVER === '1',
    timeout: 10000
  }
});
