const LANGUAGES = ['en', 'ja', 'zh'];
const PAGES = ['cc5/05-01'];

export const pagesToRender = LANGUAGES.flatMap((language) =>
	PAGES.map((page) => `/${language}/${page}`)
);
