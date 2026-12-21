<template>
    <div :class="s.cell">
        <RouterLink :to="to" :class="s.card">{{ label }}</RouterLink>
    </div>
</template>

<script setup>
    import { computed } from 'vue'

    const props = defineProps({
        count: { type: Number, required: true },
        to: { type: [Object, String], required: true },
        onlyResult: { type: Boolean, default: false },
    })

    // "+N" reads as "N more" after other results; with no other results the plus means nothing
    const label = computed(() => {
        const prefix = props.onlyResult ? '' : '+'
        return `${prefix}${props.count} ignored ${props.count === 1 ? 'movie' : 'movies'}`
    })
</script>

<style module="s">
    .cell {
        aspect-ratio: 2 / 3;
        container-type: inline-size;
    }

    .card {
        align-content: center;
        background: var(--blue-900);
        border-radius: var(--radius-xl);
        color: var(--blue-300);
        display: block;
        font-size: var(--text-xs);
        font-weight: var(--font-weight-bold);
        height: 100%;
        letter-spacing: var(--tracking-widest);
        line-height: var(--leading-tight);
        padding: var(--size-3);
        text-align: center;
        text-transform: uppercase;
        text-wrap: balance;
        transition: background var(--transition-fast), color var(--transition-fast);

        @container (min-width: 12rem) {
            font-size: var(--text-sm);
            padding: var(--size-4);
        }

        &:focus-visible {
            color: var(--blue-50);
        }

        @media (hover: hover) and (pointer: fine) {
            &:hover {
                background: var(--blue-800);
                color: var(--blue-50);
            }
        }
    }
</style>
