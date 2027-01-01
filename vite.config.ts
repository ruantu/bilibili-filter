import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import monkey from 'vite-plugin-monkey'
import tailwindcss from '@tailwindcss/vite'
import tailwindShadowDOM from 'vite-plugin-tailwind-shadowdom'

export default defineConfig({
    plugins: [
        tailwindcss(),
        tailwindShadowDOM(),
        vue(),
        monkey({
            entry: 'src/main.ts',
            userscript: {
                name: 'bilibili 过滤大师',
                namespace: 'https://github.com/ruantu/bilibili-filter',
                description: '自定义 B 站页面和播放器，使用同一份 UID 黑名单过滤视频、评论、动态和专栏。',
                author: 'ruantu',
                homepage: 'https://github.com/ruantu/bilibili-filter',
                downloadURL: 'https://github.com/ruantu/bilibili-filter/releases/latest/download/bilibili-filter.user.js',
                updateURL: 'https://github.com/ruantu/bilibili-filter/releases/latest/download/bilibili-filter.meta.js',
                license: 'MIT',
                match: ['*://*.bilibili.com/*'],
                exclude: [
                    '*://message.bilibili.com/pages/nav/header_sync',
                    '*://message.bilibili.com/pages/nav/index_new_pc_sync',
                    '*://data.bilibili.com/*',
                    '*://cm.bilibili.com/*',
                    '*://shop.bilibili.com/*',
                    '*://link.bilibili.com/*',
                    '*://passport.bilibili.com/*',
                    '*://api.bilibili.com/*',
                    '*://api.*.bilibili.com/*',
                    '*://*.chat.bilibili.com/*',
                    '*://member.bilibili.com/*',
                    '*://www.bilibili.com/tensou/*',
                    '*://www.bilibili.com/correspond/*',
                    '*://live.bilibili.com/p/html/*',
                    '*://live.bilibili.com/live-room-play-game-together',
                    '*://www.bilibili.com/blackboard/comment-detail.html*',
                    '*://www.bilibili.com/blackboard/newplayer.html*',
                    '*://www.bilibili.com/appeal/*',
                    '*://www.bilibili.com/toy/*',
                    '*://www.bilibili.com/btoy/*',
                ],
                icon: 'https://www.bilibili.com/favicon.ico',
                'run-at': 'document-start',
            },
            build: { metaFileName: true },
            generate: ({ userscript, mode }) => {
                if (mode !== 'build') return userscript
                const license = readFileSync(new URL('./LICENSE', import.meta.url), 'utf8').trim()
                return `${userscript}\n\n/*!\n${license}\n*/`
            },
        }),
    ],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
        },
    },
    css: {
        postcss: './postcss.config.js',
    },
})
