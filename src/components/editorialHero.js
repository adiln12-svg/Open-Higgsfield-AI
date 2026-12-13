// Page headline in the site's editorial style: a small pill label, a large
// light headline with one italic-serif word, and a short line underneath.
export function editorialHero({ eyebrow, title, sub }) {
    return `
        <div class="studio-hero flex flex-col items-center px-4">
            <span class="eyebrow mb-6 md:mb-8">${eyebrow}</span>
            <h1 class="display mb-5 md:mb-6">${title}</h1>
            <p class="lede max-w-xl">${sub}</p>
        </div>`;
}
