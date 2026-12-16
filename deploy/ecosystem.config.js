/**
 * PM2 production process config for Prime Aluminium Next.js 15 frontend.
 * Start:   pm2 start /var/www/prime-aluminium/deploy/ecosystem.config.js
 * Persist: pm2 save && pm2 startup systemd
 */
module.exports = {
  apps: [
    {
      name: "prime-aluminium-frontend",
      cwd: "/var/www/prime-aluminium/frontend",
      script: "node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 3000",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      kill_timeout: 5000,
      env: {
        NODE_ENV: "production",
        PORT: 3000,
        // Same-origin via Nginx (/api and /sanctum routed to Laravel)
        NEXT_PUBLIC_API_URL: "https://app.primealuminium.lk",
      },
      out_file: "/var/log/pm2/prime-aluminium-frontend.out.log",
      error_file: "/var/log/pm2/prime-aluminium-frontend.err.log",
      merge_logs: true,
      time: true,
    },
  ],
};
