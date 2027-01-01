import config from '@/config'

const startTime: number = performance.now()
let lastTime: number = startTime
let currTime: number = startTime

const wrapper = (loggingFunc: (..._args: any[]) => void | undefined) => {
    return (...innerArgs: any[]) => {
        currTime = performance.now()
        const during: string = (currTime - lastTime).toFixed(1)
        loggingFunc(`[bili-uid-cleaner] ${during} / ${currTime.toFixed(0)} ms |`, ...innerArgs)
        lastTime = currTime
    }
}

export const logger = {
    log: wrapper(console.log),
    info: wrapper(console.info),
    error: wrapper(console.error),
    debug: config.isDebugMode ? wrapper(console.debug) : () => {},
}
