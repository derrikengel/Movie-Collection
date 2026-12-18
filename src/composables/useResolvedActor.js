import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useMoviesStore } from '@/stores/movies'
import { actorSlug, parseActorSlug } from '@/lib/movies'
import { resolveActor } from '@/lib/actors'

// Resolves :actorSlug by the TMDB person ID at its front; the name part is only for readability.
export function useResolvedActor() {
    const route = useRoute()
    const moviesStore = useMoviesStore()

    const actor = computed(() => {
        const personId = parseActorSlug(route.params.actorSlug)
        if (personId === null) return null
        return resolveActor(moviesStore.movies, personId)
    })

    const actorName = computed(() => actor.value?.name ?? null)
    const actorProfilePath = computed(() => actor.value?.profilePath ?? null)
    const movies = computed(() => actor.value?.movies ?? [])
    const canonicalSlug = computed(() => actor.value ? actorSlug(actor.value.id, actor.value.name) : null)

    const notFound = computed(() =>
        !!route.params.actorSlug && moviesStore.movies.length > 0 && actor.value === null
    )

    return { actorName, actorProfilePath, canonicalSlug, movies, notFound }
}
