<template>
    <MovieGrid :movies="movies" emptyMessage="No movies found." defaultIgnoredMode="show" defaultSort="billing-asc"
        defaultSortLabel="Top Billing" />
</template>

<script setup>
    import { computed, watch } from 'vue'
    import { useRoute, useRouter } from 'vue-router'
    import MovieGrid from '@/components/grid/MovieGrid.vue'
    import { useResolvedActor } from '@/composables/useResolvedActor'
    import { usePageTitle } from '@/composables/usePageTitle'

    const route = useRoute()
    const router = useRouter()
    const { actorName, canonicalSlug, movies, notFound } = useResolvedActor()

    usePageTitle(computed(() =>
        actorName.value ? `${actorName.value} | Movie Collection` : 'Movie Collection'
    ))

    watch(notFound, (isNotFound) => {
        if (isNotFound) router.push({ name: 'home' })
    })

    // On a direct visit the movies load after this view mounts, so the router guard can't correct an
    // outdated or missing name part; swap (not push) it here, so going back never returns to it.
    watch(canonicalSlug, (slug) => {
        if (slug && route.name === 'actor' && slug !== route.params.actorSlug) {
            router.replace({ name: 'actor', params: { actorSlug: slug }, query: route.query })
        }
    }, { immediate: true })
</script>
