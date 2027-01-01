export type FilterContextMenu = {
    name: string

    fn: () => Promise<void> | void
}

export type ContextMenuTargetHandler = (target: HTMLElement) => FilterContextMenu[]
