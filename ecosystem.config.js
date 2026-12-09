module.exports = {
    apps: [
        {
            name: 'escloud',
            script: './bin/www',
            instances: 1,
            autorestart: true,
            watch: false,
            env: {
                NODE_ENV: 'production',
                PORT: 3000
            }
        }
    ]
};