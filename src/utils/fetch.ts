import { unsafeWindow } from '$'
import { logger } from '@/utils/logger'

class FetchHook {
    private static instance: FetchHook

    private preFnArr: ((input: RequestInfo | URL, init: RequestInit | undefined) => RequestInfo | URL)[] = []
    private postFnArr: ((
        input: RequestInfo | URL,
        init: RequestInit | undefined,
        resp?: Response,
    ) => Response | void | Promise<Response | void>)[] = []

    private constructor() {
        try {
            this.hook()
        } catch (err) {
            logger.error('hook fetch error', err)
        }
    }

    static getInstance(): FetchHook {
        if (!FetchHook.instance) {
            FetchHook.instance = new FetchHook()
        }
        return FetchHook.instance
    }

    addPreFn(fn: (input: RequestInfo | URL, init: RequestInit | undefined) => RequestInfo | URL) {
        this.preFnArr.push(fn)
    }

    addPostFn(
        fn: (
            input: RequestInfo | URL,
            init: RequestInit | undefined,
            resp?: Response,
        ) => Response | void | Promise<Response | void>,
    ) {
        this.postFnArr.push(fn)
    }

    hook() {
        const origFetch = unsafeWindow.fetch
        unsafeWindow.fetch = async (input, init?) => {
            try {
                this.preFnArr.forEach((fn) => {
                    input = fn(input, init)
                })
            } catch {
                return origFetch(input, init)
            }
            let resp = await origFetch(input, init)
            const origResp = resp.clone()
            try {
                for (const fn of this.postFnArr) {
                    const ans = await fn(input, init, resp)
                    if (ans) {
                        resp = ans
                    }
                }
            } catch (err) {
                logger.error('fetch hook postFnArr', err)
                return origResp
            }
            return resp
        }
    }
}

const fetchHook = FetchHook.getInstance()
export default fetchHook
