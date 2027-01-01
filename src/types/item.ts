export type Item = ISwitchItem | INumberItem | IListItem | IEditorItem | IStringItem

interface IBaseItem<T extends string> {
    type: T
    id: string
}

export interface ISwitchItem extends IBaseItem<'switch'> {
    type: 'switch'

    id: string

    name: string

    description?: string[]

    defaultEnable?: boolean

    noStyle?: boolean

    attrName?: string

    enableFn?: () => Promise<void> | void

    disableFn?: () => Promise<void> | void
    enableFnRunAt?: 'document-start' | 'document-end'
}

export interface INumberItem extends IBaseItem<'number'> {
    type: 'number'

    id: string

    name: string

    description?: string[]

    minValue: number

    maxValue: number

    step: number

    defaultValue: number

    disableValue: number

    addonText?: string

    noStyle?: boolean

    attrName?: string

    fn: (value: number) => Promise<void> | void

    disableFn?: () => Promise<void> | void
}

export interface IStringItem extends IBaseItem<'string'> {
    type: 'string'

    id: string

    name: string

    description?: string[]

    defaultValue: string

    disableValue: string

    noStyle?: boolean

    attrName?: string

    fn: (value: string) => Promise<void> | void
}

export interface IListItem extends IBaseItem<'list'> {
    type: 'list'

    id: string

    name: string

    description?: string[]

    defaultValue: string

    disableValue: string

    options: {
        value: string

        name: string

        fn?: () => Promise<void> | void
    }[]
}

export interface IEditorItem extends IBaseItem<'editor'> {
    type: 'editor'

    id: string

    name: string

    description?: string[]

    editorTitle: string

    editorDescription?: string[]

    normalizeLine?: (line: string) => string | undefined

    saveFn: () => Promise<void> | void
}
