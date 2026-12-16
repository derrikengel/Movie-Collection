import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useMoviesStore } from '@/stores/movies'
import { useToastStore } from '@/stores/toast'
import { buildMovieRow } from '@/lib/movies'

export function useMovieSubmit(form, isEditMode, getRouteSlug) {
    const submitting = ref(false)
    const submitted = ref(false)
    const submitError = ref('')
    const fieldErrors = reactive({})
    const router = useRouter()
    const moviesStore = useMoviesStore()
    const toast = useToastStore()

    async function handleSubmit() {
        submitError.value = ''
        Object.keys(fieldErrors).forEach(k => delete fieldErrors[k])

        const activeServices = form.services.filter(svc => svc.quality || svc.url)
        const hasDisc = !!form.disc_format
        if (!activeServices.length && !hasDisc) {
            fieldErrors['watch-options'] = 'Add at least one digital service or a disc format.'
        } else {
            for (const svc of activeServices) {
                if (!svc.quality) fieldErrors[`svc-${svc.service}-quality-label`] = 'Quality is required.'
                if (!svc.url) fieldErrors[`svc-${svc.service}-url`] = 'Link is required.'
            }
        }

        if (!form.title.trim()) fieldErrors['title'] = 'Title is required.'
        if (!form.poster_path.trim()) fieldErrors['poster-path'] = 'Poster image is required.'
        if (!form.release_date) fieldErrors['release-date'] = 'Release date is required.'
        if (!form.runtime_minutes) fieldErrors['runtime-hours'] = 'Runtime is required.'
        if (!form.mpaa_rating) fieldErrors['mpaa-rating'] = 'Rating is required.'
        if (form.genres.length === 0) fieldErrors['genres'] = 'At least one genre is required.'
        if (!form.description.trim()) fieldErrors['description'] = 'Description is required.'
        if (!form.acquired_at) fieldErrors['acquired-at'] = 'Date acquired is required.'

        if (Object.keys(fieldErrors).length) {
            toast.error('Fill in all required fields.')
            return
        }

        submitting.value = true

        try {
            const movieData = buildMovieRow(form, {
                isEdit: isEditMode.value,
                now: new Date().toISOString(),
            })
            const { slug } = movieData

            let movieId

            if (isEditMode.value) {
                const existing = moviesStore.movies.find(m => m.slug === getRouteSlug())
                const { data: movie, error: movieError } = await supabase
                    .from('movies')
                    .update(movieData)
                    .eq('id', existing.id)
                    .select()
                    .single()
                if (movieError) throw movieError
                movieId = movie.id

                // Replace all service rows
                await supabase.from('movie_services').delete().eq('movie_id', movieId)
            } else {
                const { data: movie, error: movieError } = await supabase
                    .from('movies')
                    .insert(movieData)
                    .select()
                    .single()
                if (movieError) throw movieError
                movieId = movie.id
            }

            const validServices = form.services.filter(svc => svc.quality || svc.url)
            if (validServices.length) {
                const { error: servicesError } = await supabase
                    .from('movie_services')
                    .insert(validServices.map(svc => ({
                        movie_id: movieId,
                        service: svc.service,
                        quality: svc.quality || null,
                        url: svc.url || null,
                    })))
                if (servicesError) throw servicesError
            }

            await moviesStore.fetchMovies()
            toast.show(
                isEditMode.value ? `${form.title} updated` : `${form.title} added to collection`,
                { type: 'success' }
            )
            submitted.value = true
            router.push({ name: 'movie', params: { slug } })
        } catch (err) {
            console.error('Movie submit failed:', err)
            submitError.value = err.message || err.details || String(err)
        } finally {
            submitting.value = false
        }
    }

    return { submitting, submitted, submitError, fieldErrors, handleSubmit }
}
