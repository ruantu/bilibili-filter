import { GM_getValue } from 'vite-plugin-monkey/dist/client'

export default {
    isDebugMode: GM_getValue('debug-mode') === true || import.meta.env.DEV,
    filterVisitSign: 'bili-uid-cleaner-filtered',
    filterHideSign: 'bili-uid-cleaner-hide',
}
