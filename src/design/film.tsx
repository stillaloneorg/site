export const planFilm = {
  id: "qvFXCYx2BhQ",
  title: "The plan",
  poster: "/assets/static-pages/v1/plan-poster.webp",
  caption: "The plan · about 2½ min",
};

export function Film({ id, title, poster, caption }: typeof planFilm) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) throw new Error("Invalid film id");

  return (
    <figure class="film">
      <a class="film-play" href={`https://www.youtube.com/watch?v=${id}`} data-film={id} data-title={title}>
        <img src={poster} width="1280" height="720" alt="" loading="lazy" decoding="async" />
        <span>Play: {title}</span>
      </a>
      <figcaption class="note">{caption} <span>Playing loads YouTube (Google).</span></figcaption>
    </figure>
  );
}
