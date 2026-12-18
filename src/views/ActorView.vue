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

    // An address with an outdated or missing name part is swapped (not pushed) for the current one,
    // so going back never returns to the outdated address.
    watch(canonicalSlug, (slug) => {
        if (slug && route.name === 'actor' && slug !== route.params.actorSlug) {
            router.replace({ name: 'actor', params: { actorSlug: slug }, query: route.query })
        }
    }, { immediate: true })
</script>
