<template>
    <section :class="s.cast">
        <h2 :class="s.heading">Top Cast</h2>
        <div :class="s.scroll">
            <!-- A cast member without a TMDB person ID has no actor page, so their card isn't a link. -->
            <component :is="member.id ? RouterLink : 'div'" v-for="member in cast"
                :key="member.id ?? member.name" :to="actorRoute(member)" :class="s.card">
                <span :class="s.actor">
                    <span :class="s.photoWrap">
                        <img v-if="member.profile_path" :src="profileUrl(member.profile_path)" alt=""
                            :class="s.photo" loading="lazy" />
                        <span v-else :class="s.silhouette" aria-hidden="true" v-html="silhouette" />
                    </span>

                    <span :class="s.name">{{ member.name }}</span>
                </span>

                <span :class="s.character">{{ member.character }}</span>
            </component>
        </div>
    </section>
</template>

<script setup>
    import { RouterLink } from 'vue-router'
    import { profileUrl } from '@/lib/tmdb'
    import { actorSlug } from '@/lib/movies'
    import silhouette from '@/assets/icons/user.svg?raw'

    function actorRoute(member) {
        if (!member.id) return undefined
        return { name: 'actor', params: { actorSlug: actorSlug(member.id, member.name) } }
    }

    defineProps({
        cast: {
            type: Array,
            required: true,
        },
    })
</script>

<style module="s">
    .cast {
        margin: var(--size-8) calc(-1 * var(--content-padding)) 0 calc(-1 * var(--content-padding));

        @media (min-width: 48rem) {
            margin-inline: 0;
        }
    }

    .heading {
        color: var(--blue-500);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-bold);
        letter-spacing: var(--tracking-widest);
        line-height: var(--leading-tight);
        margin-bottom: var(--size-3);
        padding-inline: var(--content-padding);
        text-transform: uppercase;

        @media (min-width: 48rem) {
            padding-inline: 0;
        }
    }

    .scroll {
        display: flex;
        gap: var(--size-3);
        overflow-x: auto;
        padding-bottom: var(--size-3);
        padding-inline: var(--content-padding);
        scroll-padding-inline: var(--content-padding);
        scrollbar-width: thin;
        scrollbar-color: var(--blue-800) transparent;
        scroll-snap-type: x proximity;

        @media (min-width: 48rem) {
            padding-inline: 0;
            scroll-padding-inline: 0;
        }
    }

    .card {
        display: flex;
        flex-direction: column;
        flex: 0 0 6rem;
        gap: var(--size-1);
        scroll-snap-align: start;

        @media (min-width: 48rem) {
            flex: 0 0 7rem;
        }
    }

    .actor {
        display: flex;
        flex-direction: column;
        gap: var(--size-3);
        width: 100%;
    }

    .photoWrap {
        aspect-ratio: 3 / 4;
        border-radius: var(--radius-lg);
        display: block;
        overflow: hidden;
        width: 100%;
    }

    .photo,
    .silhouette {
        background-color: var(--blue-900);
        display: block;
        height: 100%;
        object-fit: cover;
        object-position: 0 25%;
        transform-origin: 50% 25%;
        transition: scale var(--transition-normal);
        width: 100%;
        will-change: scale;

        @media (hover: hover) and (pointer: fine) {
            a.card:hover & {
                scale: 1.05;
            }
        }
    }

    .silhouette {
        align-items: center;
        color: var(--blue-800);
        display: flex;
        font-size: var(--text-6xl);
        justify-content: center;
    }

    .name {
        color: var(--blue-50);
        font-size: var(--text-sm);
        font-weight: var(--font-weight-semibold);
        line-height: var(--leading-tight);
        text-wrap: pretty;

        @media (hover: hover) and (pointer: fine) {
            a.card:hover & {
                text-decoration-line: underline;
                text-decoration-thickness: 0.0625em;
            }
        }
    }

    .character {
        color: var(--blue-300);
        font-size: var(--text-xs);
        font-weight: var(--font-weight-medium);
        line-height: var(--leading-tight);
        text-wrap: pretty;
    }
</style>
