module.exports = {
  apps: [
    {
      name: "cloudflared",
      script: "C:/Users/trent.valentine/AppData/Local/Microsoft/WinGet/Packages/Cloudflare.cloudflared_Microsoft.Winget.Source_8wekyb3d8bbwe/cloudflared.exe",
      args: "tunnel --config C:/Users/trent.valentine/.cloudflared/config.yml run",
      interpreter: "none",
      autorestart: true,
      watch: false,
    },
    {
      name: "hermes-cortex",
      script: "C:/Users/trent.valentine/AppData/Local/hermes/hermes-agent/venv/Scripts/python.exe",
      args: "-m hermes_cli.main -p default dashboard --skip-build --port 9119 --host 127.0.0.1 --open-profile cortex --no-open",
      interpreter: "none",
      cwd: "C:/Users/trent.valentine/AppData/Local/hermes/hermes-agent",
      autorestart: true,
      watch: false,
      restart_delay: 3000,
    },
  ],
};
