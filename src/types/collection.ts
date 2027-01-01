import { Item } from './item'

export type Group = {
    name: string

    fold?: boolean

    items: Item[]
}

export type Rule = {
    name: string

    groups: Group[]

    style?: HTMLStyleElement

    isSpecial?: boolean

    checkFn: () => boolean
}
