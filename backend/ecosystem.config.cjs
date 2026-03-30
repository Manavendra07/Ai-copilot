// ecosystem.config.cjs — PM2 Cluster Config
// Scales the backend across ALL CPU cores for lakh-user capacity
// Usage: pm2 start ecosystem.config.cjs
module.exports = {
  apps: [{
    name: 'ai-copilot-backend',
    script: './server.js',
    instances: 'max',          // Use ALL available CPU cores
    exec_mode: 'cluster',      // Enable Node.js cluster mode
    watch: false,
    max_memory_restart: '512M', // Restart if memory exceeds 512MB
    env: {
      NODE_ENV: 'production',
      PORT: 5000
    },
    exp_backoff_restart_delay: 100,
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss'
  }]
};
