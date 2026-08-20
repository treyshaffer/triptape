/**
 * DevGallery — the UI session's visual test page.
 *
 * Not part of the shipped app: it renders every component in src/components
 * against real rows from public/data/*.json, including the awkward ones
 * (a 1-genre city, a 165-genre city, a genre with no "Sound of" playlist).
 *
 * To view it, temporarily point src/App.tsx at this file. Do not commit that.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { City, CityGenre, TripStop } from './lib/types';

import ItineraryBuilder from './components/ItineraryBuilder';
import TripCarousel from './components/TripCarousel';
import CityCard from './components/CityCard';
import GenreChip from './components/GenreChip';
import SpotifyEmbed from './components/SpotifyEmbed';
import ComboPlaylistView from './components/ComboPlaylistView';
import NowPlayingBar from './components/NowPlayingBar';

// Real rows lifted verbatim from public/data/cities.json so the gallery stresses
// the actual shape (and the actual extremes: Okinawa has 1 genre, London 165).
const FIXTURE_CITIES: City[] = [
  {
    name: "Paris", slug: "paris", fullName: "Paris, Paris, France",
    region: "Paris", country: "France",
    genres: [
      { slug: "rbfrancais", name: "r&b francais", score: 0.857, color: "#A69602", previewUrl: "https://p.scdn.co/mp3-preview/620e4ead4be92e33aeda73aeaa54046830c5bc5c", example: "KeBlack \"LAISSE MOI\"", popularity: 109 },
      { slug: "cloudrapfrancais", name: "cloud rap francais", score: 0.818, color: "#8D9904", previewUrl: "https://p.scdn.co/mp3-preview/d8775cc66d27d1bce8bed3d761798fee5f123354", example: "Roshi \"Journal de bord\"", popularity: 105 },
      { slug: "drillfrancais", name: "drill francais", score: 0.81, color: "#989303", previewUrl: "https://p.scdn.co/mp3-preview/b07cbb4d8ea2ccb2cf9fe062b32a51aa5d747f0e", example: "Norsacce Berlusconi \"Phoenix\"", popularity: 105 },
      { slug: "rapfrancais", name: "rap francais", score: 0.792, color: "#A49302", previewUrl: "https://p.scdn.co/mp3-preview/7d8d059f0e31f62b7637e4179130c6ecb3e1c391", example: "Shotas \"LVC\"", popularity: 110 },
      { slug: "electropopfrancais", name: "electro-pop francais", score: 0.758, color: "#959536", previewUrl: "https://p.scdn.co/mp3-preview/00be3a1cf12bfb38563a8c8244248388f9990173", example: "The Pirouettes \"L'escalier\"", popularity: 102 },
      { slug: "frenchtechno", name: "french techno", score: 0.743, color: "#BD8AC8", previewUrl: "https://p.scdn.co/mp3-preview/821bf68438e88c7e261749544708a41db8e60171", example: "AIROD \"Golden Pills\"", popularity: 102 },
      { slug: "popurbaine", name: "pop urbaine", score: 0.736, color: "#AC9103", previewUrl: "https://p.scdn.co/mp3-preview/d1f8288c1c6a5b26d3cbcb31c1718837757d88e1", example: "Niro \"Qui sait ? (feat. ElGrandeToto)\"", popularity: 115 },
      { slug: "frenchorchestra", name: "french orchestra", score: 0.727, color: "#319280", previewUrl: "https://p.scdn.co/mp3-preview/66750ba383b8c5403f2d42ad054b540b56b7652b", example: "Orchestre de Paris \"Die Walküre, WWV 86B - Concert version / Act 3: The Ride Of The Walkyres\"", popularity: 100 },
      { slug: "oldschoolrapfrancais", name: "old school rap francais", score: 0.725, color: "#B57B0F", previewUrl: "https://p.scdn.co/mp3-preview/e6e98b26fc6a5c8f9e7a974e5435653f6578a025", example: "Zoxea \"Rap musique que j'aime\"", popularity: 103 },
      { slug: "nouvellechansonfrancaise", name: "nouvelle chanson francaise", score: 0.724, color: "#81931E", previewUrl: "https://p.scdn.co/mp3-preview/8798183e12852f74771390bd9c3a9c505311ab68", example: "Jeanne Cherhal \"Brandt Rhapsodie (Bonus)\"", popularity: 104 },
      { slug: "frenchhiphop", name: "french hip hop", score: 0.72, color: "#AE8905", previewUrl: "https://p.scdn.co/mp3-preview/58d86b35819bf30c3cd3779b590511b3f672edd2", example: "Heuss L'enfoiré \"Saiyan\"", popularity: 116 },
      { slug: "newfrenchtouch", name: "new french touch", score: 0.714, color: "#A7935C", previewUrl: "https://p.scdn.co/mp3-preview/6c3ee961bebf059f47afc6a120d61a12f2c4b03a", example: "Møme \"Aloha\"", popularity: 105 },
      { slug: "musiqueancienne", name: "musique ancienne", score: 0.7, color: "#24AC90", previewUrl: "https://p.scdn.co/mp3-preview/d6cab26a8aac1cf031183b8982794132c535e647", example: "Ensemble les Surprises \"Canzoni overo sonate concertate per chiesa e camera, Op. 12: No. 19, Ballo detto Eccardo\"", popularity: 100 },
      { slug: "rapcalme", name: "rap calme", score: 0.694, color: "#899905", previewUrl: "https://p.scdn.co/mp3-preview/42b9c0be7fcba9c84c6d75da55927e29bc8b7629", example: "Leith \"Entre mes mains\"", popularity: 103 },
      { slug: "frenchclassicalpiano", name: "french classical piano", score: 0.667, color: "#1BA4D8", previewUrl: "https://p.scdn.co/mp3-preview/759005c6c03aa4ebaec877f61df7f36d011cdfb3", example: "Bertrand Chamayou \"Ravel: Pavane pour une infante défunte, M. 19\"", popularity: 100 },
      { slug: "frenchindietronica", name: "french indietronica", score: 0.65, color: "#9B9464", previewUrl: "https://p.scdn.co/mp3-preview/74236ed73055a2648d3f5d6d618a0336a3115dcd", example: "Kazy Lambist \"Love Song (feat. Glasses)\"", popularity: 104 },
      { slug: "frenchrock", name: "french rock", score: 0.621, color: "#8D8612", previewUrl: "https://p.scdn.co/mp3-preview/702278b04ee64dd36906cf48a11ee3bf9a8b9f22", example: "Les Wampas \"Manu Chao - Single Version\"", popularity: 105 },
      { slug: "frenchindiepop", name: "french indie pop", score: 0.608, color: "#96913C", previewUrl: "https://p.scdn.co/mp3-preview/7f9bab09434f3bd8a136f381b8c1ff2a2ecf4eed", example: "Isaac Delusion \"couleur menthe à l'eau\"", popularity: 105 },
      { slug: "rapinde", name: "rap inde", score: 0.6, color: "#AE8117", previewUrl: "https://p.scdn.co/mp3-preview/ab6fb892b2e68211277be3730a415e4ebefc428b", example: "L'Hexaler \"Les yeux fermés - Remix\"", popularity: 101 },
      { slug: "rapconscient", name: "rap conscient", score: 0.576, color: "#AC8A07", previewUrl: "https://p.scdn.co/mp3-preview/a4d3630f17d3decd9889c6518292cc4fc090a521", example: "Médine \"Grand Paris\"", popularity: 108 },
      { slug: "frenchpsychedelic", name: "french psychedelic", score: 0.565, color: "#A38B61", previewUrl: "https://p.scdn.co/mp3-preview/570aaef972db3b80ffa2071aec01cdf05f84dddf", example: "Forever Pavot \"La belle affaire\"", popularity: 101 },
      { slug: "rockalternatiffrancais", name: "rock alternatif francais", score: 0.556, color: "#BD713E", previewUrl: "https://p.scdn.co/mp3-preview/04309c3480e34a20bf9996ed43f446df5f04a4ef", example: "Johnny Mafia \"I'm Sentimental\"", popularity: 101 },
      { slug: "frenchpop", name: "french pop", score: 0.556, color: "#9F8808", previewUrl: "https://p.scdn.co/mp3-preview/c4ea074194e84f4d281e0adebbcc21b660b4259b", example: "Amir \"Longtemps\"", popularity: 109 },
      { slug: "frenchmovietunes", name: "french movie tunes", score: 0.55, color: "#6E902A", previewUrl: "https://p.scdn.co/mp3-preview/2b867425ada0a77d4e2610600acce88b4bafe6bf", example: "Jean Piat \"Soyez Prêtes\"", popularity: 101 },
      { slug: "frenchpostpunk", name: "french post-punk", score: 0.533, color: "#9E834B", previewUrl: "https://p.scdn.co/mp3-preview/92b3a45726ec26de263972825f74c6bd71a2d851", example: "Guerre Froide \"Demain Berlin\"", popularity: 100 },
      { slug: "varietefrancaise", name: "variete francaise", score: 0.533, color: "#A58B03", previewUrl: "https://p.scdn.co/mp3-preview/463723f7eaf449e7983687ae752ef5113c399c17", example: "Les Frangines \"Donnez-moi\"", popularity: 103 },
      { slug: "vintagechanson", name: "vintage chanson", score: 0.529, color: "#4C9507", previewUrl: "https://p.scdn.co/mp3-preview/56cdcd55645a1eef33d34e51015f1c2db65caeeb", example: "Reda Caire \"Si Tu Reviens\"", popularity: 100 },
      { slug: "earlyfrenchpunk", name: "early french punk", score: 0.529, color: "#CA6429", previewUrl: "https://p.scdn.co/mp3-preview/8906ab360000071a6cf6ea6644d5a07207c6fda0", example: "Les Olivensteins \"Fier de ne rien faire\"", popularity: 100 },
      { slug: "yeye", name: "ye ye", score: 0.526, color: "#758C07", previewUrl: "https://p.scdn.co/mp3-preview/c2481c1728af73551f2de1b3c7fceaa593e7b8f5", example: "Nicoletta \"Mamy Blue\"", popularity: 103 },
      { slug: "chanson", name: "chanson", score: 0.511, color: "#6B9107", previewUrl: "https://p.scdn.co/mp3-preview/8de86861b43512362a32d9e5afb72ae98a9a6a14", example: "Alain Souchon \"Foule sentimentale\"", popularity: 107 },
      { slug: "frenchshoegaze", name: "french shoegaze", score: 0.5, color: "#9C8883", previewUrl: "https://p.scdn.co/mp3-preview/7c997a5e0eaa8fd472cd5420740930f29dba1683", example: "Bryan's Magic Tears \"Ghetto Blaster\"", popularity: 102 },
      { slug: "frenchsynthpop", name: "french synthpop", score: 0.48, color: "#A08D49", previewUrl: "https://p.scdn.co/mp3-preview/efedfba82d81ac898dddc76777397e19bab37b60", example: "Flavien Berger \"La fête noire\"", popularity: 103 },
      { slug: "frenchindiefolk", name: "french indie folk", score: 0.478, color: "#76962F", previewUrl: "https://p.scdn.co/mp3-preview/ce9a020f86b5100facc92106688f563d5ad5f905", example: "Moriarty \"Jimmy\"", popularity: 101 },
      { slug: "comediemusicale", name: "comedie musicale", score: 0.45, color: "#939010", previewUrl: "https://p.scdn.co/mp3-preview/cbdd94d04b91d058692ae0d5f82233b5df6df8d1", example: "Damien Sargue \"Les rois du monde - Roméo & Juliette, Les enfants de Vérone\"", popularity: 101 },
      { slug: "frenchtechhouse", name: "french tech house", score: 0.444, color: "#C388B9", previewUrl: "https://p.scdn.co/mp3-preview/6817ef1cfed52d141d9ee1552af1b59d1b60e938", example: "Chicks Luv Us \"Connection\"", popularity: 102 },
      { slug: "zoukriddim", name: "zouk riddim", score: 0.429, color: "#B89108", previewUrl: "https://p.scdn.co/mp3-preview/30b0592f9f6874ef6405f66f781d4278130da497", example: "Datcha Dollar'z \"Tek it to dem\"", popularity: 101 },
      { slug: "hiphopexperimental", name: "hip-hop experimental", score: 0.421, color: "#9F845A", previewUrl: "https://p.scdn.co/mp3-preview/54206eacb6d25b706a46fd63b276c3d1dae3ce2c", example: "Al'Tarba \"More Pressure\"", popularity: 101 },
      { slug: "rapfrancaisnouvellevague", name: "rap francais nouvelle vague", score: 0.417, color: "#85991B", previewUrl: "https://p.scdn.co/mp3-preview/9feed9be80250da32efc1a281f066b4dc8c6d24c", example: "bupropion. \"les gens normaux\"", popularity: 101 },
      { slug: "rockindependantfrancais", name: "rock independant francais", score: 0.406, color: "#A88429", previewUrl: "https://p.scdn.co/mp3-preview/aa00ef94ddeda27cda49a690f48ebfd973d3aa1b", example: "Deportivo \"Parmi Eux\"", popularity: 101 },
      { slug: "frenchreggae", name: "french reggae", score: 0.405, color: "#AF860C", previewUrl: "https://p.scdn.co/mp3-preview/68a34df63a44519b46a3b3de68a44d2db5d4c47f", example: "Yaniss Odua \"Rouge jaune vert\"", popularity: 102 },
      { slug: "frenchmetal", name: "french metal", score: 0.4, color: "#D65957", previewUrl: "https://p.scdn.co/mp3-preview/281129bab48411d1fe385fda7617373063077e5f", example: "Blut Aus Nord \"Chorea Macchabeorum\"", popularity: 101 },
      { slug: "filterhouse", name: "filter house", score: 0.373, color: "#BD8065", previewUrl: "https://p.scdn.co/mp3-preview/d620951f963688301eab90755263d97f8bef6fac", example: "Étienne de Crécy \"You\"", popularity: 105 },
      { slug: "vintagefrenchelectronic", name: "vintage french electronic", score: 0.357, color: "#7D8978", previewUrl: "https://p.scdn.co/mp3-preview/65d336d44de7dafcb6a17ab8aa5c32fd689a645a", example: "François de Roubaix \"Dernier domicile connu - Bande originale du film \"Dernier domicile connu\"\"", popularity: 101 },
      { slug: "classicfrenchpop", name: "classic french pop", score: 0.357, color: "#968609", previewUrl: "https://p.scdn.co/mp3-preview/8ab9025b2120658847166562dd7442f60a3df626", example: "Thierry Pastor \"Le coup de folie\"", popularity: 102 },
      { slug: "frenchjazz", name: "french jazz", score: 0.333, color: "#599193", previewUrl: "https://p.scdn.co/mp3-preview/c9f76f6ed608c9f36d84afd646001191257463e6", example: "Laurent De Wilde \"Easy come easy go - Edit\"", popularity: 101 },
      { slug: "frenchgaragerock", name: "french garage rock", score: 0.333, color: "#CB664E", previewUrl: "https://p.scdn.co/mp3-preview/79b5ab2309cc93d6b9493ff6f190482e7c99df33", example: "Th Da Freak \"Serie A\"", popularity: 100 },
      { slug: "frenchdnb", name: "french dnb", score: 0.333, color: "#D7889F", previewUrl: "https://p.scdn.co/mp3-preview/c0b61df230d718646fb3d1d0ed47f73f89f92c2a", example: "Skylark \"DANCING COLOURS\"", popularity: 100 },
      { slug: "frenchpunk", name: "french punk", score: 0.324, color: "#D95B18", previewUrl: "https://p.scdn.co/mp3-preview/31b1f996e4676a136ce46b3a8f129aa4bd035734", example: "Guerilla Poubelle \"Demain il pleut\"", popularity: 101 },
      { slug: "electrofox", name: "electrofox", score: 0.321, color: "#B68662", previewUrl: "https://p.scdn.co/mp3-preview/b0c50b6ea47305fd64f02454b0fd3158435f8666", example: "Yuksek \"Cadenza - Edit\"", popularity: 102 },
      { slug: "frenchexperimentalrock", name: "french experimental rock", score: 0.286, color: "#9B7D6A", previewUrl: "https://p.scdn.co/mp3-preview/9cfb7a775ac1d963524ea77068d74ae723ab684c", example: "Diabologum \"365 jours ouvrables\"", popularity: 100 },
      { slug: "frenchfolkpop", name: "french folk pop", score: 0.273, color: "#97880A", previewUrl: "https://p.scdn.co/mp3-preview/545d87e31457756f3d32ee496c1bcc22c48a2716", example: "Tournée Générale \"Avancer Mes Groles\"", popularity: 101 },
      { slug: "frenchpostrock", name: "french post-rock", score: 0.263, color: "#8F8CB3", previewUrl: "https://p.scdn.co/mp3-preview/84d1953b904953ad4042cb56783378034eaceaee", example: "Lost in Kiev \"Insomnia\"", popularity: 100 },
      { slug: "destroytechno", name: "destroy techno", score: 0.256, color: "#C183A3", previewUrl: "https://p.scdn.co/mp3-preview/b06556027ac9aa6db4cdcb4da11592953aa3c061", example: "Jensen Interceptor \"Boy U Nasty\"", popularity: 100 },
    ],
  },
  {
    name: "Amsterdam", slug: "amsterdam", fullName: "Amsterdam, Amsterdam, Netherlands",
    region: "Amsterdam", country: "Netherlands",
    genres: [
      { slug: "dutchedm", name: "dutch edm", score: 0.696, color: "#D27F56", previewUrl: "https://p.scdn.co/mp3-preview/80d72fb7608fd4c389aa0dc73b6fab3c8b2ee046", example: "Mesto \"Leyla\"", popularity: 106 },
      { slug: "dutchrappop", name: "dutch rap pop", score: 0.58, color: "#A1940F", previewUrl: "https://p.scdn.co/mp3-preview/2105c3845bdbaf838801117dafafa7d6343ec284", example: "Equalz \"Stop Met Typen\"", popularity: 104 },
      { slug: "dutchhiphop", name: "dutch hip hop", score: 0.543, color: "#A48E0C", previewUrl: "https://p.scdn.co/mp3-preview/b9db080693fb2af296bfbac73d144f49dc1aa32c", example: "D-Double \"Draai Ollos\"", popularity: 106 },
      { slug: "dutchsingersongwriter", name: "dutch singer-songwriter", score: 0.524, color: "#639C11", previewUrl: "https://p.scdn.co/mp3-preview/88a09cfa570bc2f7c3cae98d90e7b5426dde1e72", example: "Judy Blank \"Tangled up in You\"", popularity: 101 },
      { slug: "dutchrb", name: "dutch r&b", score: 0.5, color: "#889510", previewUrl: "https://p.scdn.co/mp3-preview/3fdc547612c0bdd2de09d9eeff207f3a21af9753", example: "Full Crate \"A Storm on a Summers Day\"", popularity: 101 },
      { slug: "dutchindie", name: "dutch indie", score: 0.493, color: "#938925", previewUrl: "https://p.scdn.co/mp3-preview/39179debe2740f6e86a711cc7c18935dc45d9bf1", example: "Spinvis \"Voor Ik Vergeet\"", popularity: 102 },
      { slug: "dutchtechhouse", name: "dutch tech house", score: 0.472, color: "#C389B6", previewUrl: "https://p.scdn.co/mp3-preview/e8dc35d428347ef6bc0506da33fc6154839045fc", example: "Prunk \"Drive\"", popularity: 101 },
      { slug: "dutchmoombahton", name: "dutch moombahton", score: 0.455, color: "#B4893B", previewUrl: "https://p.scdn.co/mp3-preview/df18214beb77e8e4f6f84b5d54b2da3078827340", example: "VERSANO \"Makilla\"", popularity: 100 },
      { slug: "nederreggae", name: "nederreggae", score: 0.455, color: "#A3890D", previewUrl: "https://p.scdn.co/mp3-preview/905da20972a7928905f7cf1bf5ff69e353b54d65", example: "Doe Maar \"Sinds 1 Dag Of 2 (32 Jaar)\"", popularity: 101 },
      { slug: "dutchindierock", name: "dutch indie rock", score: 0.442, color: "#A68032", previewUrl: "https://p.scdn.co/mp3-preview/0a33ec07290cc7cb75d5c77effeac0cfffceccd5", example: "Korfbal \"Attak\"", popularity: 101 },
      { slug: "dutchdrill", name: "dutch drill", score: 0.438, color: "#93910A", previewUrl: "https://p.scdn.co/mp3-preview/2143400c83b8917d1751329f3b9a1898cef4e5f1", example: "Shennumbanine \"Gangster Party\"", popularity: 101 },
      { slug: "dutchrock", name: "dutch rock", score: 0.429, color: "#97860C", previewUrl: "https://p.scdn.co/mp3-preview/088ac9456f01716dfe85e0b0fbcf7811642ddaa7", example: "Van Dik Hout \"Stil In Mij\"", popularity: 104 },
      { slug: "dutchtrap", name: "dutch trap", score: 0.4, color: "#99930D", previewUrl: "https://p.scdn.co/mp3-preview/76bd80ebe19d2903964221a8eac8f4642c99fe81", example: "Tony Tony \"Gaan\"", popularity: 101 },
      { slug: "dutchpop", name: "dutch pop", score: 0.397, color: "#8D8E09", previewUrl: "https://p.scdn.co/mp3-preview/e58a6b3c59fd208fa3a7e1ffecd0fd22ede4baca", example: "Maan \"Stiekem\"", popularity: 106 },
      { slug: "nederpop", name: "nederpop", score: 0.36, color: "#878814", previewUrl: "https://p.scdn.co/mp3-preview/25242b870979fd70243b80448294fc4b5f85b5fe", example: "Earth & Fire \"Weekend\"", popularity: 102 },
      { slug: "levenslied", name: "levenslied", score: 0.353, color: "#B08008", previewUrl: "https://p.scdn.co/mp3-preview/a1aa8bccd488801cf38be83bc5f1eea3a0da3408", example: "Rob Van Daal \"Ik Ga Leven - Goldfinger Remix\"", popularity: 103 },
      { slug: "dutchtrance", name: "dutch trance", score: 0.35, color: "#D17A70", previewUrl: "https://p.scdn.co/mp3-preview/e7cd0073553eb32bb0d823a7f27e1c591a7b3a89", example: "Re:Locate \"Resource - ReChill\"", popularity: 103 },
      { slug: "vintagedutchpop", name: "vintage dutch pop", score: 0.348, color: "#728F14", previewUrl: "https://p.scdn.co/mp3-preview/49471a0e80f7d958fbb8d8c299de46359183570f", example: "Annie De Reuver \"Kijk Eens In De Poppetjes Van Mijn Ogen\"", popularity: 101 },
      { slug: "dutchexperimentalelectronic", name: "dutch experimental electronic", score: 0.286, color: "#9B8AC2", previewUrl: "https://p.scdn.co/mp3-preview/b244e82f31cd6a017b54a76451874d76b76f8c1d", example: "Gamma Intel \"Golden Hoop (Gamma Intel Remix)\"", popularity: 100 },
      { slug: "dutchblues", name: "dutch blues", score: 0.263, color: "#988222", previewUrl: "https://p.scdn.co/mp3-preview/5b096c6ff67cd122fdca06e9a8a50869f9dcc337", example: "Cuby & The Blizzards \"Window Of My Eyes - From \"The American\" Soundtrack\"", popularity: 100 },
      { slug: "dutchhouse", name: "dutch house", score: 0.258, color: "#D27A53", previewUrl: "https://p.scdn.co/mp3-preview/f81e2e8a2bb25f1c8eedd11622ca9cfdb8eb9cd4", example: "Blasterjaxx \"Narco\"", popularity: 108 },
    ],
  },
  {
    name: "Berlin", slug: "berlin", fullName: "Berlin, Berlin, Germany",
    region: "Berlin", country: "Germany",
    genres: [
      { slug: "psychokore", name: "psychokore", score: 0.655, color: "#B88010", previewUrl: "https://p.scdn.co/mp3-preview/0268388dc9b8fe940ee6aed772dee79dfcb2de69", example: "Perverz \"Cloud\"", popularity: 101 },
      { slug: "ostrock", name: "ostrock", score: 0.649, color: "#9A820C", previewUrl: "https://p.scdn.co/mp3-preview/5a43938bc79e7b115776226299e6c77d779436d3", example: "Electra \"Nie zuvor\"", popularity: 101 },
      { slug: "deepeurohouse", name: "deep euro house", score: 0.603, color: "#A599A7", previewUrl: "https://p.scdn.co/mp3-preview/8d4d1722315642e499f08abc1a09a80977a276e0", example: "Oliver Schories \"Caprice\"", popularity: 104 },
      { slug: "germanclassicalpiano", name: "german classical piano", score: 0.6, color: "#21A1C2", previewUrl: "https://p.scdn.co/mp3-preview/0662724ebecfb196e53ec80dfbb91333e43fbb9e", example: "Tal & Groethuysen \"16 Waltzes, Op. 39 (Version for Piano Duet): No. 15 in A-Flat Major\"", popularity: 100 },
      { slug: "germanrb", name: "german r&b", score: 0.538, color: "#8F980D", previewUrl: "https://p.scdn.co/mp3-preview/cf7c953c4a03b795e58d247026623c3d99b9439f", example: "Remoe \"Nackt\"", popularity: 102 },
      { slug: "germantechhouse", name: "german tech house", score: 0.517, color: "#B293C9", previewUrl: "https://p.scdn.co/mp3-preview/49ad02165e33a114c2f3f5b62aa8aa6171541dc8", example: "Marcus Meinhardt \"Rabbit Hole - Stereo Express Remix\"", popularity: 100 },
      { slug: "germancloudrap", name: "german cloud rap", score: 0.51, color: "#95970E", previewUrl: "https://p.scdn.co/mp3-preview/ffdd4cb66110a802482d36f3e4278b2e5e456057", example: "Holy Modee \"Lourinhã Freestyle\"", popularity: 103 },
      { slug: "germanpop", name: "german pop", score: 0.492, color: "#A4860B", previewUrl: "https://p.scdn.co/mp3-preview/6b4c397203176cc18b0b8939996c37bfc55c75a1", example: "Juli \"Perfekte Welle\"", popularity: 111 },
      { slug: "germanhouse", name: "german house", score: 0.476, color: "#AA949B", previewUrl: "https://p.scdn.co/mp3-preview/fee6b7280b549d46af88c33ea636b431077a9ce4", example: "Super Flu \"Tool Time\"", popularity: 102 },
      { slug: "germantechno", name: "german techno", score: 0.468, color: "#BE858A", previewUrl: "https://p.scdn.co/mp3-preview/852f930a7028eed234e29ff035a9c8f42a5f5449", example: "Marc Romboy \"Atlas - Adriatique Remix\"", popularity: 106 },
      { slug: "germanpoprock", name: "german pop rock", score: 0.467, color: "#AB860E", previewUrl: "https://p.scdn.co/mp3-preview/24362c450f2ef0e26327bcb32079f3b9d9a12c66", example: "Revolverheld \"Ich lass für dich das Licht an\"", popularity: 102 },
      { slug: "germandance", name: "german dance", score: 0.462, color: "#C98127", previewUrl: "https://p.scdn.co/mp3-preview/16c22a0c0d24439355d4759c866b94cd5605a98b", example: "LIZOT \"This Is The Life\"", popularity: 106 },
      { slug: "germanalternativerap", name: "german alternative rap", score: 0.457, color: "#A98612", previewUrl: "https://p.scdn.co/mp3-preview/fb7fef15fb15cc24d5208e17685dfaca6b0acd27", example: "Edgar Wasser \"Jesus war geil\"", popularity: 104 },
      { slug: "germanundergroundrap", name: "german underground rap", score: 0.45, color: "#A58D11", previewUrl: "https://p.scdn.co/mp3-preview/b27b401f636cc7df09664dd8d810f1c9d6e91f84", example: "Bangs \"COLD CASE\"", popularity: 102 },
      { slug: "liedermacher", name: "liedermacher", score: 0.45, color: "#738408", previewUrl: "https://p.scdn.co/mp3-preview/0b7b4898ed4f50c2c2bf44a4681a87c23cc22178", example: "Hannes Wader \"Heute hier, morgen dort\"", popularity: 102 },
      { slug: "germanelectronica", name: "german electronica", score: 0.448, color: "#8A92AD", previewUrl: "https://p.scdn.co/mp3-preview/754ab3a06d2be316e74cbc69a278c5ec7fcd408f", example: "Tarwater \"Be Late\"", popularity: 100 },
      { slug: "germanindiepop", name: "german indie pop", score: 0.438, color: "#9F8C2B", previewUrl: "https://p.scdn.co/mp3-preview/6c3c12f4d54e85499adc77aebdeb0a1cbe5999dd", example: "Betterov \"Schlaf gut\"", popularity: 100 },
      { slug: "germandrill", name: "german drill", score: 0.435, color: "#A28F11", previewUrl: "https://p.scdn.co/mp3-preview/81da3f48d920eee7d4b4b6ccab2e451c1744e838", example: "OSAMA \"Wax\"", popularity: 105 },
      { slug: "germantrap", name: "german trap", score: 0.429, color: "#949B09", previewUrl: "https://p.scdn.co/mp3-preview/073b5cb9f1ad505eaf8774925d4c184ca838a29f", example: "Mo$art \"Bitte Bleib\"", popularity: 103 },
      { slug: "frauenrap", name: "frauenrap", score: 0.406, color: "#95960C", previewUrl: "https://p.scdn.co/mp3-preview/20a4f7922b2f0484a3ee3f62e25c4f8e53f33d68", example: "badmómzjay \"Airplanes\"", popularity: 103 },
      { slug: "ostschlager", name: "ostschlager", score: 0.4, color: "#818E05", previewUrl: "https://p.scdn.co/mp3-preview/b97a834ddb781251623c5c11cb058afc28c98b3a", example: "Andreas Holm \"Morgenrot - Abendrot\"", popularity: 100 },
      { slug: "antideutsche", name: "antideutsche", score: 0.394, color: "#C07613", previewUrl: "https://p.scdn.co/mp3-preview/f26418c8af7619111dcaae89882e95465caaa535", example: "Egotronic \"Rannte der Sonne hinterher\"", popularity: 102 },
      { slug: "germanhiphop", name: "german hip hop", score: 0.392, color: "#A78F12", previewUrl: "https://p.scdn.co/mp3-preview/fde79b7f740702c6e292119e6ece55764b247d5d", example: "Jamule \"Liege wieder wach\"", popularity: 115 },
      { slug: "modulartechno", name: "modular techno", score: 0.385, color: "#BD8AD2", previewUrl: "https://p.scdn.co/mp3-preview/8426e9d21baf933cc32f865664e8d9a1fdf5c4a1", example: "Surgeon \"Subcultures\"", popularity: 100 },
      { slug: "rawtechno", name: "raw techno", score: 0.381, color: "#CE83CE", previewUrl: "https://p.scdn.co/mp3-preview/01e6723a03706e1644fbb3a68ed44ecffa14f840", example: "Hadone \"Hope Reminds Me Of Her\"", popularity: 101 },
      { slug: "germanindierock", name: "german indie rock", score: 0.379, color: "#AF7F26", previewUrl: "https://p.scdn.co/mp3-preview/523643fa3eeec3f1a92989fdcafb9d08eeabb431", example: "Tomte \"Ich sang die ganze Zeit von dir\"", popularity: 100 },
      { slug: "germanindiefolk", name: "german indie folk", score: 0.348, color: "#769714", previewUrl: "https://p.scdn.co/mp3-preview/dc260409e9bb772629815b14c0fb1218858faf18", example: "Wolfgang Müller \"Blickfeld\"", popularity: 101 },
      { slug: "schlager", name: "schlager", score: 0.344, color: "#C77F06", previewUrl: "https://p.scdn.co/mp3-preview/c79767545c5c468e55286a7eadd971786f7acd45", example: "Christin Stark \"Kein Plan\"", popularity: 104 },
      { slug: "germanrock", name: "german rock", score: 0.343, color: "#AE740C", previewUrl: "https://p.scdn.co/mp3-preview/02aa55629a354795469a22482175e388449acb92", example: "BAP \"Verdamp lang her\"", popularity: 105 },
      { slug: "deepgermanhiphop", name: "deep german hip hop", score: 0.323, color: "#B2881C", previewUrl: "https://p.scdn.co/mp3-preview/8b287272944f2ec0036509f0f48701a9120bb560", example: "Rapido \"Dornenkranzflavour\"", popularity: 102 },
      { slug: "germanindie", name: "german indie", score: 0.308, color: "#9A8727", previewUrl: "https://p.scdn.co/mp3-preview/eae3ed34d540ce647c238fda91453a714c1ad8db", example: "Gisbert Zu Knyphausen \"Dreh dich nicht um\"", popularity: 103 },
      { slug: "germanboombap", name: "german boom bap", score: 0.304, color: "#998131", previewUrl: "https://p.scdn.co/mp3-preview/fd9aae014eeb2e003c2e0ca12ffbce7bffe38152", example: "Dennis Real \"Escorial\"", popularity: 101 },
      { slug: "germandnb", name: "german dnb", score: 0.304, color: "#DA85A8", previewUrl: "https://p.scdn.co/mp3-preview/03747894f433860d76f2f5c539f119b2252a845a", example: "Zombie Cats \"No More\"", popularity: 100 },
      { slug: "germanalternativerock", name: "german alternative rock", score: 0.3, color: "#C67117", previewUrl: "https://p.scdn.co/mp3-preview/d3517936f2fd89e1ab68ff1aa99b449d169aded8", example: "H-Blockx \"Countdown To Insanity\"", popularity: 102 },
      { slug: "germanpostpunk", name: "german post-punk", score: 0.278, color: "#BC744E", previewUrl: "https://p.scdn.co/mp3-preview/63b803255a879623072a58ff75f6133b16b5bab8", example: "Erregung Öffentlicher Erregung \"Wo soll ich hin\"", popularity: 100 },
      { slug: "hardgroove", name: "hardgroove", score: 0.276, color: "#D483D9", previewUrl: "https://p.scdn.co/mp3-preview/b80f2fc56c584117fb0a13cc0d1c75c0930f92a0", example: "Nicolas Vogler \"Warehouse Jazz\"", popularity: 100 },
      { slug: "classicschlager", name: "classic schlager", score: 0.275, color: "#9F8506", previewUrl: "https://p.scdn.co/mp3-preview/b80181e4f53b820b7110a1a96bbc1667a9d1b0ed", example: "Katja Ebstein \"Wunder gibt es immer wieder\"", popularity: 104 },
      { slug: "hardtechno", name: "hard techno", score: 0.269, color: "#D37FD4", previewUrl: "https://p.scdn.co/mp3-preview/fcad5c9ba714b030b4f3f52c420b6332de74b8b1", example: "Brecc \"Rave Attack\"", popularity: 101 },
      { slug: "experimentaltechno", name: "experimental techno", score: 0.264, color: "#B489C4", previewUrl: "https://p.scdn.co/mp3-preview/47def3a9b0e063b0df8cd37d422610ddc47dd06e", example: "Forest Drive West \"Creation Dub\"", popularity: 100 },
      { slug: "minimaltechno", name: "minimal techno", score: 0.263, color: "#AE91C7", previewUrl: "https://p.scdn.co/mp3-preview/a2b5c546aa604c205ddbada01421a9f938e542c8", example: "Ricardo Villalobos \"Recat\"", popularity: 103 },
      { slug: "digitalhardcore", name: "digital hardcore", score: 0.25, color: "#D55B6F", previewUrl: "https://p.scdn.co/mp3-preview/d26352307d0460c0377d997efa77632cc191a9a2", example: "Ec8or \"Think About\"", popularity: 102 },
      { slug: "microhouse", name: "microhouse", score: 0.25, color: "#9C91BB", previewUrl: "https://p.scdn.co/mp3-preview/970433dd35825dfd9a57de60b0665e8f9bee1c52", example: "Isolée \"Let's Dence\"", popularity: 102 },
    ],
  },
  {
    name: "Okinawa", slug: "okinawa", fullName: "Okinawa, Okinawa, Japan",
    region: "Okinawa", country: "Japan",
    genres: [
      { slug: "okinawanpop", name: "okinawan pop", score: 0.857, color: "#B67F17", previewUrl: "https://p.scdn.co/mp3-preview/0c1fbf79c5a0bbaf67f5d678e2318b75b6b4ab2f", example: "BEGIN \"島人ぬ宝\"", popularity: 102 },
    ],
  },
  {
    name: "London", slug: "london-england", fullName: "London, England, United Kingdom",
    region: "England", country: "United Kingdom",
    genres: [
      { slug: "londonrap", name: "london rap", score: 0.982, color: "#A88B06", previewUrl: "https://p.scdn.co/mp3-preview/6e0b05bf16a0d20ae2dff00e828b311be5c62626", example: "Yung Fume \"Secrets (feat. Lil Durk)\"", popularity: 103 },
      { slug: "ukalternativepop", name: "uk alternative pop", score: 0.909, color: "#968E1C", previewUrl: "https://p.scdn.co/mp3-preview/5c70671d300023689f92f565aa23cfa82c6daf39", example: "James Blake \"Mile High (feat. Travis Scott & Metro Boomin)\"", popularity: 105 },
      { slug: "londonindie", name: "london indie", score: 0.905, color: "#A88320", previewUrl: "https://p.scdn.co/mp3-preview/4a9e9651f00a874c5ec9965d3aef6fc5409ab73e", example: "The Big Moon \"Your Light\"", popularity: 101 },
      { slug: "ukchristianrap", name: "uk christian rap", score: 0.9, color: "#A08B0A", previewUrl: "https://p.scdn.co/mp3-preview/ff1198a8a115ce2edbf99991e100c6106c7eba5f", example: "Still Shadey \"Wait and See\"", popularity: 100 },
      { slug: "ukdancehall", name: "uk dancehall", score: 0.893, color: "#B5880C", previewUrl: "https://p.scdn.co/mp3-preview/3fdbf33d61385c878c4f95f032a745b89bab1e9c", example: "Kojo Funds \"Check (with RAYE)\"", popularity: 102 },
      { slug: "ukcontemporaryrb", name: "uk contemporary r&b", score: 0.88, color: "#89950C", previewUrl: "https://p.scdn.co/mp3-preview/6a52d94723c825a92f1198a294694bcf304a2b16", example: "Jaz Karis \"THERAPY\"", popularity: 107 },
      { slug: "westend", name: "west end", score: 0.872, color: "#529319", previewUrl: "https://p.scdn.co/mp3-preview/12b392e3cc855bc7d190edb1a3085b5382192c77", example: "Andrew Lloyd Webber \"The Phantom Of the Opera - From 'The Phantom Of The Opera' Motion Picture\"", popularity: 101 },
      { slug: "grime", name: "grime", score: 0.871, color: "#BB8116", previewUrl: "https://p.scdn.co/mp3-preview/dbede690464211c46751eb837b9a096c5a7313e8", example: "D Double E \"Afterthought\"", popularity: 105 },
      { slug: "ukdrill", name: "uk drill", score: 0.847, color: "#9E880B", previewUrl: "https://p.scdn.co/mp3-preview/8c5401706350e8ee53e84b031f02004ed79d1ec0", example: "Y.cb \"No Hook\"", popularity: 104 },
      { slug: "chilldrill", name: "chill drill", score: 0.846, color: "#899203", previewUrl: "https://p.scdn.co/mp3-preview/d813d663fe55620a57856a15a1dc12074f24460f", example: "Ronzo \"Left Back - Remix\"", popularity: 103 },
      { slug: "afroswing", name: "afroswing", score: 0.833, color: "#A39208", previewUrl: "https://p.scdn.co/mp3-preview/3a1580e32d1a577428f64d1aeb5ea347f4f71d4b", example: "One Acen \"Vice Versa\"", popularity: 103 },
      { slug: "ukalternativehiphop", name: "uk alternative hip hop", score: 0.831, color: "#9C8618", previewUrl: "https://p.scdn.co/mp3-preview/e9542e1c30f3446c5e1af4bf801548f669e53a00", example: "Finn Foxell \"Cool Bless Safe\"", popularity: 103 },
      { slug: "ukhiphop", name: "uk hip hop", score: 0.815, color: "#AE860E", previewUrl: "https://p.scdn.co/mp3-preview/f337aef4bda66c39b5405c5b67a968bc40d2e4e0", example: "Sneakbo \"Love Is A Gamble (feat. Kida Kudz)\"", popularity: 109 },
      { slug: "ukpop", name: "uk pop", score: 0.813, color: "#989105", previewUrl: "https://p.scdn.co/mp3-preview/28f56f19466d4fd09f4e791e0f40bd694c5c6cf9", example: "Griff \"Vertigo\"", popularity: 119 },
      { slug: "ukgarage", name: "uk garage", score: 0.804, color: "#BC7D4F", previewUrl: "https://p.scdn.co/mp3-preview/d4ecd2007b270cfa3a4ef9721662da7e478c626c", example: "Architechs \"Body Groove - Mix Mc Version\"", popularity: 101 },
      { slug: "britishsoul", name: "british soul", score: 0.796, color: "#998A0F", previewUrl: "https://p.scdn.co/mp3-preview/7c85f376ca9618554d26d16c4768431da5ce20af", example: "GABRIELLE \"Out Of Reach\"", popularity: 109 },
      { slug: "britishblues", name: "british blues", score: 0.795, color: "#A27824", previewUrl: "https://p.scdn.co/mp3-preview/7158555616ff08c18b474500d258817bde01c08b", example: "Savoy Brown \"Hellbound Train\"", popularity: 103 },
      { slug: "instrumentalgrime", name: "instrumental grime", score: 0.731, color: "#B3885D", previewUrl: "https://p.scdn.co/mp3-preview/4739904c53410b4c740000d06878e7d22b43d60f", example: "Trends \"Nocturnal\"", popularity: 102 },
      { slug: "ukfunky", name: "uk funky", score: 0.727, color: "#B98A38", previewUrl: "https://p.scdn.co/mp3-preview/cfc31c9c4637f3e6bd6df0a4b28eb9e69a86ff12", example: "Donae'o \"Gone in the Morning - Tough Love Remix\"", popularity: 104 },
      { slug: "britishsingersongwriter", name: "british singer-songwriter", score: 0.718, color: "#5D9E18", previewUrl: "https://p.scdn.co/mp3-preview/de82ae7b724ff7944682a2b0f531619c6076af14", example: "Billie Marten \"La Lune\"", popularity: 104 },
      { slug: "britishjazz", name: "british jazz", score: 0.712, color: "#6D8B7A", previewUrl: "https://p.scdn.co/mp3-preview/4ffa7e0b768e1ab5d17d078df367f74f199f3a49", example: "Ezra Collective \"What Am I to Do?\"", popularity: 101 },
      { slug: "melodicdrill", name: "melodic drill", score: 0.7, color: "#939103", previewUrl: "https://p.scdn.co/mp3-preview/e65f04840ec38dbd44ae91e78c0dfa186e24f468", example: "JBEE \"Next Up - S4-E2, Pt. 1\"", popularity: 106 },
      { slug: "ukcontemporaryjazz", name: "uk contemporary jazz", score: 0.684, color: "#868E97", previewUrl: "https://p.scdn.co/mp3-preview/df0377a14fa380ade596603ffbe5e1a1282d6459", example: "Golden Mean \"Orbit Trip\"", popularity: 101 },
      { slug: "britishsoundtrack", name: "british soundtrack", score: 0.673, color: "#409EC1", previewUrl: "https://p.scdn.co/mp3-preview/5a2b99a8876a41c334c35755c45d3267b0ebeb93", example: "Ilan Eshkeri \"47 Ronin\"", popularity: 104 },
      { slug: "oldschoolukhiphop", name: "old school uk hip hop", score: 0.667, color: "#BC7529", previewUrl: "https://p.scdn.co/mp3-preview/fd87456438fb4da9bd7a567b6a4c5e9595b9b820", example: "Hardnoise \"Untitled\"", popularity: 100 },
      { slug: "ukpostpunkrevival", name: "uk post-punk revival", score: 0.652, color: "#C47046", previewUrl: "https://p.scdn.co/mp3-preview/2d4594d2571d39e73f36720e80e1d3b93d9b1f5b", example: "Egyptian Blue \"Nylon Wire\"", popularity: 101 },
      { slug: "dub", name: "dub", score: 0.647, color: "#889240", previewUrl: "https://p.scdn.co/mp3-preview/f3f959d60df31da925160d570cd945c9649806a3", example: "Prince Jammy \"Rude Boy\"", popularity: 102 },
      { slug: "britishchoir", name: "british choir", score: 0.634, color: "#279945", previewUrl: "https://p.scdn.co/mp3-preview/a87a643ff80858b652135129620f062f40779519", example: "Gloucester Cathedral Choir \"God Save the Queen (Arr. T. Arne for Choir & Organ)\"", popularity: 100 },
      { slug: "uknoiserock", name: "uk noise rock", score: 0.625, color: "#C95484", previewUrl: "https://p.scdn.co/mp3-preview/d129a64c87087b7da38b43ba78dd197f9ebfa7fd", example: "USA Nails \"Feel Worse\"", popularity: 100 },
      { slug: "uktechhouse", name: "uk tech house", score: 0.619, color: "#D280BB", previewUrl: "https://p.scdn.co/mp3-preview/dc1ca66a65c067f479058344b1f945a99b71c32e", example: "Iglesias \"Fusion\"", popularity: 101 },
      { slug: "britishindierock", name: "british indie rock", score: 0.618, color: "#BE7615", previewUrl: "https://p.scdn.co/mp3-preview/8535ebeaad36ca58303d220561f1d7e9a32afa86", example: "The Maccabees \"Toothpaste Kisses\"", popularity: 103 },
      { slug: "ukgrevival", name: "ukg revival", score: 0.618, color: "#C77C76", previewUrl: "https://p.scdn.co/mp3-preview/da95c1258a48233a9d5210e1c37506111c359d4b", example: "Smokey Bubblin' B \"Poison\"", popularity: 101 },
      { slug: "pubrock", name: "pub rock", score: 0.611, color: "#B76D1E", previewUrl: "https://p.scdn.co/mp3-preview/086ccde158b4818e27086fe34551ca1d71d86aca", example: "Graham Parker \"Almost Thanksgiving Day\"", popularity: 101 },
      { slug: "classicukpop", name: "classic uk pop", score: 0.593, color: "#8A860C", previewUrl: "https://p.scdn.co/mp3-preview/0852bd01eb654f9c9e93c76bd889edb45f94643a", example: "Gallagher And Lyle \"I Wanna Stay With You\"", popularity: 102 },
      { slug: "ukdance", name: "uk dance", score: 0.585, color: "#C88430", previewUrl: "https://p.scdn.co/mp3-preview/d156060faa3d61d5fa3ea817f7ebc4008a954549", example: "Nathan Dawe \"21 Reasons (feat. Ella Henderson)\"", popularity: 113 },
      { slug: "dreampunk", name: "dreampunk", score: 0.562, color: "#7689C0", previewUrl: "https://p.scdn.co/mp3-preview/743e698a0cd6bd235a12baffc5150ab9e31c7c90", example: "AUT2M \"Atmosphere Control\"", popularity: 101 },
      { slug: "britishorchestra", name: "british orchestra", score: 0.558, color: "#369BAA", previewUrl: "https://p.scdn.co/mp3-preview/a9328ebab3b3a8e505c7f8c597ce3652fd84d6ac", example: "Royal Liverpool Philharmonic Orchestra \"Cavalleria rusticana: Intermezzo\"", popularity: 101 },
      { slug: "bigbeat", name: "big beat", score: 0.545, color: "#C37976", previewUrl: "https://p.scdn.co/mp3-preview/f5116c8aefb7c756b56f933283d19eb59c14b7aa", example: "Propellerheads \"History Repeating - Knee Length Mix\"", popularity: 103 },
      { slug: "musicaladvocacy", name: "musical advocacy", score: 0.545, color: "#8F880B", previewUrl: "https://p.scdn.co/mp3-preview/a07a1ae9d8e9a9ef04e27bc2be38828af0ee373a", example: "X Factor Finalists 2009 \"You Are Not Alone\"", popularity: 101 },
      { slug: "2step", name: "2-step", score: 0.545, color: "#C47972", previewUrl: "https://p.scdn.co/mp3-preview/69b53f22fcfadbde0a3286814d87161990ad5734", example: "Yosh \"Inverted\"", popularity: 100 },
      { slug: "ukhouse", name: "uk house", score: 0.541, color: "#C6818C", previewUrl: "https://p.scdn.co/mp3-preview/7c8b4ef99a875abe96a9bb48e7260eee449a62e7", example: "WEISS \"Feel My Needs\"", popularity: 102 },
      { slug: "ukexperimentalelectronic", name: "uk experimental electronic", score: 0.526, color: "#9283AC", previewUrl: "https://p.scdn.co/mp3-preview/f9f1b2bfa5251b435acba4b98556991cb7f68bdb", example: "Lee Gamble \"Blurring\"", popularity: 102 },
      { slug: "neosingersongwriter", name: "neo-singer-songwriter", score: 0.519, color: "#749C06", previewUrl: "https://p.scdn.co/mp3-preview/ac3206cce8d660a8927d16f9247cf3a90c4a3f98", example: "Gabrielle Aplin \"Losing Me\"", popularity: 103 },
      { slug: "talentshow", name: "talent show", score: 0.516, color: "#B18406", previewUrl: "https://p.scdn.co/mp3-preview/9569ed39233720069f71c9e0503af9b2862c33d6", example: "Olly Murs \"Troublemaker (feat. Flo Rida)\"", popularity: 111 },
      { slug: "ukreggae", name: "uk reggae", score: 0.511, color: "#99901D", previewUrl: "https://p.scdn.co/mp3-preview/e7d34836eba2dc4fb455db6b1190c0cab22c5ade", example: "Jah Shaka \"Jah Shall Reign Dub\"", popularity: 102 },
      { slug: "britishinvasion", name: "british invasion", score: 0.509, color: "#987D20", previewUrl: "https://p.scdn.co/mp3-preview/e9ef32f32f8ecd35001b0d4a9edcbf992330094e", example: "Billy J. Kramer \"Bad to Me\"", popularity: 109 },
      { slug: "channelislandsindie", name: "channel islands indie", score: 0.5, color: "#948C23", previewUrl: "https://p.scdn.co/mp3-preview/10dcb3719076436859800aa22bf86da05b8114c7", example: "Buffalo Huddleston Band \"Chillin'\"", popularity: 101 },
      { slug: "britfunk", name: "brit funk", score: 0.5, color: "#B57837", previewUrl: "https://p.scdn.co/mp3-preview/76e904103a8e55d207465f7b1467bb091ed16127", example: "David Joseph \"You Can't Hide (Your Love From Me) - Original 12\" Mix\"", popularity: 101 },
      { slug: "brokenbeat", name: "broken beat", score: 0.5, color: "#A98668", previewUrl: "https://p.scdn.co/mp3-preview/b0dfbb6146114d5dc7a00c3088709ddcdb1f10a5", example: "4hero \"Les Fleur\"", popularity: 100 },
      { slug: "loversrock", name: "lovers rock", score: 0.5, color: "#8E930C", previewUrl: "https://p.scdn.co/mp3-preview/bc9048d23144b6f3869bd4a18dcae8debf1e7471", example: "Frankie Paul \"Stuck On\"", popularity: 102 },
      { slug: "europop", name: "europop", score: 0.5, color: "#BE7F12", previewUrl: "https://p.scdn.co/mp3-preview/eef43d18f73d83ff358852d874dd564f55e86932", example: "Ace of Base \"All That She Wants\"", popularity: 110 },
      { slug: "drumandbass", name: "drum and bass", score: 0.483, color: "#DC8088", previewUrl: "https://p.scdn.co/mp3-preview/9f1a80ac55f5bba0694d147dc829c39cbce7adc9", example: "Dillinja \"Hard Noize - Break Remix\"", popularity: 104 },
      { slug: "britishclassicalpiano", name: "british classical piano", score: 0.48, color: "#21A1C3", previewUrl: "https://p.scdn.co/mp3-preview/4423bbe58e0471b17db02036ac93f9e1696dc663", example: "Paul Lewis \"Sonata No. 14 \"Moonlight\" in C-Sharp Minor\", Op. 27 No. 2: I. Adagio sostenuto\"", popularity: 100 },
      { slug: "britcore", name: "britcore", score: 0.474, color: "#C2713C", previewUrl: "https://p.scdn.co/mp3-preview/c4cfb23299c6339280bc11d47ca3a5a7db90399d", example: "Killa Instinct \"The Bambi Murders - Vocal Mix\"", popularity: 100 },
      { slug: "jungle", name: "jungle", score: 0.469, color: "#DB7C8C", previewUrl: "https://p.scdn.co/mp3-preview/0d73c3c06ae14451f17fe16c793b9637bbba0dc9", example: "Ray Keith \"Chopper\"", popularity: 101 },
      { slug: "indieanthemfolk", name: "indie anthem-folk", score: 0.468, color: "#6E9C12", previewUrl: "https://p.scdn.co/mp3-preview/e8fa13df443d5d8dcbcef790ad22aa4be99c54fe", example: "Harrison Storm \"Be Slow\"", popularity: 106 },
      { slug: "englishindierock", name: "english indie rock", score: 0.467, color: "#BD7814", previewUrl: "https://p.scdn.co/mp3-preview/27d58691bdfb406fa7c12e2fd5305dffa3c63c03", example: "The Clause \"In My Element\"", popularity: 103 },
      { slug: "acidjazz", name: "acid jazz", score: 0.457, color: "#AC7F54", previewUrl: "https://p.scdn.co/mp3-preview/26a2d9cf68be7bc70fd29746418a31e317f0dd34", example: "Galliano \"Prince Of Peace\"", popularity: 101 },
      { slug: "lightmusic", name: "light music", score: 0.455, color: "#3F98A8", previewUrl: "https://p.scdn.co/mp3-preview/f34b1ccde0d220653e21bcc960504614ee43505f", example: "Ernest Tomlinson \"Little Serenade\"", popularity: 100 },
      { slug: "weightless", name: "weightless", score: 0.455, color: "#998C92", previewUrl: "https://p.scdn.co/mp3-preview/3f074e5173d0fec0c4df91b554ca138a79d662de", example: "Rabit \"Angelica\"", popularity: 100 },
      { slug: "classicdubstep", name: "classic dubstep", score: 0.455, color: "#B18C8F", previewUrl: "https://p.scdn.co/mp3-preview/3a32ee13d96f2988a0ff045b41ca5e827aa20bc2", example: "Pinch \"Qawwali\"", popularity: 101 },
      { slug: "windensemble", name: "wind ensemble", score: 0.455, color: "#17ADD9", previewUrl: "https://p.scdn.co/mp3-preview/d121d958e4d1abbdd637add5a9f4339e4eb8ec06", example: "Les Vents Français \"Beethoven: Trio for Oboe, Clarinet and Bassoon C Major, Op. 87: II. Adagio\"", popularity: 100 },
      { slug: "ukrockabilly", name: "uk rockabilly", score: 0.444, color: "#C06F11", previewUrl: "https://p.scdn.co/mp3-preview/a448b7a228fb4ad4f3d94d5bfc40e8661fbcdbf1", example: "Bob & The Bearcats \"Hold on Tight\"", popularity: 100 },
      { slug: "ukamericana", name: "uk americana", score: 0.438, color: "#7C930E", previewUrl: "https://p.scdn.co/mp3-preview/5ff8ed0a8779b44aaa6040a16fce9cd8c92a1a2a", example: "Bear's Den \"Above The Clouds Of Pompeii\"", popularity: 103 },
      { slug: "ukdnb", name: "uk dnb", score: 0.431, color: "#DB838B", previewUrl: "https://p.scdn.co/mp3-preview/bd11813b73f3adc93cd553bb71576c3ac9f34b05", example: "T>I \"Dye Migration - Serum Remix\"", popularity: 102 },
      { slug: "newwave", name: "new wave", score: 0.431, color: "#B97521", previewUrl: "https://p.scdn.co/mp3-preview/37e6049e5c604a5a0b0c0c5ef68208f72e0fed38", example: "The Human League \"Don't You Want Me\"", popularity: 113 },
      { slug: "reggae", name: "reggae", score: 0.429, color: "#8B901F", previewUrl: "https://p.scdn.co/mp3-preview/54be3e2b272ef71a520789998792328a5b306aea", example: "Bunny Wailer \"Dream Land\"", popularity: 106 },
      { slug: "britishexperimental", name: "british experimental", score: 0.426, color: "#7F7596", previewUrl: "https://p.scdn.co/mp3-preview/c617d7c4e5b3e66570dd20a46751ad518bebaa59", example: "Coil \"Tattooed Man - Remastered\"", popularity: 100 },
      { slug: "britishcontemporaryclassical", name: "british contemporary classical", score: 0.424, color: "#209E7D", previewUrl: "https://p.scdn.co/mp3-preview/26e278189bdbc93a2472245102699efb546ac462", example: "James MacMillan \"O Radiant Dawn\"", popularity: 101 },
      { slug: "futuregarage", name: "future garage", score: 0.424, color: "#AA8D9E", previewUrl: "https://p.scdn.co/mp3-preview/bd46a2992dec0ee2c045279408e24a38bc9535be", example: "Joy Orbison \"better\"", popularity: 103 },
      { slug: "crankwave", name: "crank wave", score: 0.423, color: "#BA744A", previewUrl: "https://p.scdn.co/mp3-preview/ed29cf8b3c43e352168516177322c98fc035c04c", example: "Squid \"Swing (In A Dream)\"", popularity: 103 },
      { slug: "kentindie", name: "kent indie", score: 0.412, color: "#A97A26", previewUrl: "https://p.scdn.co/mp3-preview/57d138c760dc69e612447a71eaf752827252e828", example: "SOFT PLAY \"Punk's Dead\"", popularity: 100 },
      { slug: "deepgroovehouse", name: "deep groove house", score: 0.409, color: "#CC815D", previewUrl: "https://p.scdn.co/mp3-preview/9be6a01ff285653dd5da07f513aef0087d028fdf", example: "Ryan Blyth \"Show Me\"", popularity: 103 },
      { slug: "experimentalfolk", name: "experimental folk", score: 0.4, color: "#579B75", previewUrl: "https://p.scdn.co/mp3-preview/6026e44361cf28d7bfb3f823b7392eb4b4a3eefb", example: "Weyes Blood \"Andromeda\"", popularity: 101 },
      { slug: "britishdanceband", name: "british dance band", score: 0.4, color: "#438F53", previewUrl: "https://p.scdn.co/mp3-preview/2b29852938826ff5966b00b454502e92e72f6edc", example: "Henry Hall & The BBC Dance Orchestra \"I'm Putting All My Eggs In One Basket\"", popularity: 100 },
      { slug: "nuskoolbreaks", name: "nu skool breaks", score: 0.394, color: "#C97D8A", previewUrl: "https://p.scdn.co/mp3-preview/49f2b61c782d6d3113e924ae6f39d2856cca6af9", example: "Freq Nasty \"Fresh\"", popularity: 101 },
      { slug: "britishcomedy", name: "british comedy", score: 0.39, color: "#6B7309", previewUrl: "https://p.scdn.co/mp3-preview/28961fc2c64785a32c30e7787798e1397d34815e", example: "Andy Parsons \"Bus Whisperer\"", popularity: 100 },
      { slug: "classicbhangra", name: "classic bhangra", score: 0.385, color: "#C07413", previewUrl: "https://p.scdn.co/mp3-preview/0af8d6bebaf868eaa0b2e45a2ba6ad4f0fd54114", example: "Balwinder Safri \"O Chan Mere Makhna\"", popularity: 101 },
      { slug: "hardvapour", name: "hardvapour", score: 0.385, color: "#7E8CAE", previewUrl: "https://p.scdn.co/mp3-preview/7040a05cefb6815100996441e7216dc843947d27", example: "２８１４ \"恢复\"", popularity: 101 },
      { slug: "indiejazz", name: "indie jazz", score: 0.382, color: "#8A8C79", previewUrl: "https://p.scdn.co/mp3-preview/4d0f70c99316d90aa824a680604e0d07ed86a685", example: "Makaya McCraven \"Autumn In New York\"", popularity: 102 },
      { slug: "ukpostpunk", name: "uk post-punk", score: 0.38, color: "#B96A46", previewUrl: "https://p.scdn.co/mp3-preview/1a024b6c942ed5535bbdfb2ec076fd40a16968b6", example: "Magazine \"Shot By Both Sides\"", popularity: 106 },
      { slug: "sophistipop", name: "sophisti-pop", score: 0.378, color: "#A3801F", previewUrl: "https://p.scdn.co/mp3-preview/ad9ef06d5f0b61e72c9e2b2fc9ecdb385b47b522", example: "ABC \"The Look Of Love, Pt.1\"", popularity: 107 },
      { slug: "breakbeat", name: "breakbeat", score: 0.375, color: "#D2787C", previewUrl: "https://p.scdn.co/mp3-preview/f5cde90aa22b17438153b658220847dc9c85fddd", example: "Drumattic Twins \"Feelin Kinda Strange\"", popularity: 102 },
      { slug: "dancehall", name: "dancehall", score: 0.375, color: "#B48A03", previewUrl: "https://p.scdn.co/mp3-preview/638c3ebeb323434e0149984657a9af6277493253", example: "Govana \"1Matik\"", popularity: 107 },
      { slug: "rootsreggae", name: "roots reggae", score: 0.375, color: "#8A911C", previewUrl: "https://p.scdn.co/mp3-preview/0e8cc7c26c28e4751c67cf37ea7913a4f6392196", example: "Freddie McGregor \"Big Ship\"", popularity: 106 },
      { slug: "ukposthardcore", name: "uk post-hardcore", score: 0.37, color: "#D4641A", previewUrl: "https://p.scdn.co/mp3-preview/0289eb0d73a602ffc11e4f4461f62efabae15351", example: "Hell Is For Heroes \"I Can Climb Mountains\"", popularity: 101 },
      { slug: "ukstonerrock", name: "uk stoner rock", score: 0.367, color: "#C06F55", previewUrl: "https://p.scdn.co/mp3-preview/0bfd1a2117810c9f3aefe8fabc7823ff2b79c2da", example: "Elephant Tree \"Echoes\"", popularity: 100 },
      { slug: "ukdub", name: "uk dub", score: 0.365, color: "#929767", previewUrl: "https://p.scdn.co/mp3-preview/cdf1d577ea96fb2188cbcf43c297da492dd92cbf", example: "Murray Man \"Come Ina the Dancehall\"", popularity: 101 },
      { slug: "musichall", name: "music hall", score: 0.364, color: "#508C16", previewUrl: "https://p.scdn.co/mp3-preview/509cace929b5a62d370359eaf67abfcb0b95c5cd", example: "Tommy Handley \"Forty Seven Ginger Headed Sailors\"", popularity: 100 },
      { slug: "britishindustrial", name: "british industrial", score: 0.364, color: "#947486", previewUrl: "https://p.scdn.co/mp3-preview/5da2b6aebe6028e831017c54d48569ff068afc6a", example: "Test Dept \"Fuckhead\"", popularity: 100 },
      { slug: "britpop", name: "britpop", score: 0.36, color: "#B97621", previewUrl: "https://p.scdn.co/mp3-preview/965410f1ef2fedb9474077ae8c6f4de167493863", example: "The Bluetones \"Slight Return\"", popularity: 107 },
      { slug: "oldschoolbassline", name: "old school bassline", score: 0.36, color: "#C87D57", previewUrl: "https://p.scdn.co/mp3-preview/5199997ede7fc7685dc66fbef4f1399a4ff04579", example: "Bassboy \"Thru Your Mind\"", popularity: 101 },
      { slug: "minimaldnb", name: "minimal dnb", score: 0.36, color: "#AD8CBD", previewUrl: "https://p.scdn.co/mp3-preview/af4498a5fd855ad76651c6d696c9bc3bd19248ab", example: "dBridge \"True Romance\"", popularity: 100 },
      { slug: "modrevival", name: "mod revival", score: 0.36, color: "#BF6B22", previewUrl: "https://p.scdn.co/mp3-preview/334fd8dbca4c6a725b6e13d72ce9614f0fa7bf00", example: "The Directions \"Three Bands Tonite\"", popularity: 101 },
      { slug: "glamrock", name: "glam rock", score: 0.358, color: "#AC711A", previewUrl: "https://p.scdn.co/mp3-preview/140ac147a161594b2af013c36f29ee52495df989", example: "T. Rex \"Get It On\"", popularity: 111 },
      { slug: "ambienttrance", name: "ambient trance", score: 0.357, color: "#9988C1", previewUrl: "https://p.scdn.co/mp3-preview/1350a0aef66aaa15973aed1751d98881be08817c", example: "Carbon Based Lifeforms \"Interloper\"", popularity: 100 },
      { slug: "deeppunkrock", name: "deep punk rock", score: 0.355, color: "#C95923", previewUrl: "https://p.scdn.co/mp3-preview/47268f5aca93c31e521aece43c4b29632837d185", example: "Satan's Rats \"You Make Me Sick\"", popularity: 100 },
      { slug: "protohyperpop", name: "proto-hyperpop", score: 0.353, color: "#A98744", previewUrl: "https://p.scdn.co/mp3-preview/45ffb6371104d20d77be9122964bf00f17d50c2a", example: "EASYFUN \"Be Your USA\"", popularity: 102 },
      { slug: "indiesoul", name: "indie soul", score: 0.351, color: "#928E4A", previewUrl: "https://p.scdn.co/mp3-preview/632d6c82c76df12239b31e81936f7ca316a3d45b", example: "Tom Misch \"It Runs Through Me\"", popularity: 109 },
      { slug: "militaryband", name: "military band", score: 0.35, color: "#5480B0", previewUrl: "https://p.scdn.co/mp3-preview/f2da43f7f1d0ace9721d32a9790d4ec4d7f2c520", example: "The Band Of The Life Guards \"Post Horn Galop\"", popularity: 100 },
      { slug: "newrave", name: "new rave", score: 0.345, color: "#BD7D45", previewUrl: "https://p.scdn.co/mp3-preview/632037798d8c706947c37b51757671d363ceb7c7", example: "Klaxons \"Golden Skans\"", popularity: 105 },
      { slug: "britishdeathmetal", name: "british death metal", score: 0.345, color: "#E43988", previewUrl: "https://p.scdn.co/mp3-preview/4b029a5e29b381c2e73706f2c55c5df66badddb9", example: "Benediction \"Stormcrow\"", popularity: 100 },
      { slug: "newromantic", name: "new romantic", score: 0.344, color: "#B4791D", previewUrl: "https://p.scdn.co/mp3-preview/e17625c0d5ffe9165cec52e953f6175c7b1b5420", example: "Thompson Twins \"Hold Me Now\"", popularity: 113 },
      { slug: "liquidfunk", name: "liquid funk", score: 0.34, color: "#D58CA1", previewUrl: "https://p.scdn.co/mp3-preview/cb08b6f0ed22eb8950a8fca358e46eef078b2739", example: "Villem \"Let It Breathe\"", popularity: 102 },
      { slug: "nasheed", name: "nasheed", score: 0.333, color: "#6F9409", previewUrl: "https://p.scdn.co/mp3-preview/c31001da908ea49efc11fc625b6dd74267fd4029", example: "Nazeel Azami \"Ya Ummi\"", popularity: 103 },
      { slug: "triphop", name: "trip hop", score: 0.333, color: "#9F886F", previewUrl: "https://p.scdn.co/mp3-preview/139744ebfb0f9be242465e337fab2d16b7992cb3", example: "The Herbaliser \"The Sensual Woman\"", popularity: 106 },
      { slug: "artrock", name: "art rock", score: 0.333, color: "#917D29", previewUrl: "https://p.scdn.co/mp3-preview/c82f78cdb980913052039da865227c934160df33", example: "Yes \"Owner of a Lonely Heart\"", popularity: 110 },
      { slug: "dubreggae", name: "dub reggae", score: 0.326, color: "#9E9969", previewUrl: "https://p.scdn.co/mp3-preview/d257c0f5c1447b0b6561ecb60965da6b94c72c57", example: "Iron Dubz \"Tuff Like Iron\"", popularity: 100 },
      { slug: "ukbass", name: "uk bass", score: 0.321, color: "#BB86AD", previewUrl: "https://p.scdn.co/mp3-preview/9b7cad3cd47a7991c1d167d24aa63017dbfae060", example: "An Avrin \"Paticake\"", popularity: 100 },
      { slug: "historicallyinformedperformance", name: "historically informed performance", score: 0.321, color: "#26A258", previewUrl: "https://p.scdn.co/mp3-preview/bc7e8d7b89a853fcad13e675057855d23a030f49", example: "Akademie für Alte Musik Berlin \"Overture (Suite) No. 2 in B Minor, BWV 1067: V. Polonaise - Double\"", popularity: 100 },
      { slug: "halftimednb", name: "halftime dnb", score: 0.316, color: "#BF847C", previewUrl: "https://p.scdn.co/mp3-preview/11177342c55a2615574fd1525fd7dc4b005c1914", example: "Noer the Boy \"100 Tendrils\"", popularity: 100 },
      { slug: "englishrenaissance", name: "english renaissance", score: 0.316, color: "#20A76E", previewUrl: "https://p.scdn.co/mp3-preview/7fa1344aecf3ab94d84845db75b14928956f5913", example: "Christopher Tye \"In nomine: Rachell’s Weepinge\"", popularity: 100 },
      { slug: "deepdnb", name: "deep dnb", score: 0.314, color: "#D285A0", previewUrl: "https://p.scdn.co/mp3-preview/168a5185257a9c709b6e75f969575e6800bb7a91", example: "Ill Truth \"Flex\"", popularity: 101 },
      { slug: "ukdiypunk", name: "uk diy punk", score: 0.312, color: "#DC571D", previewUrl: "https://p.scdn.co/mp3-preview/657639a3119ffc85df36757e6d5c296315cdd6c1", example: "Pizzatramp \"My Back's Fucking Fucked\"", popularity: 100 },
      { slug: "spytrack", name: "spytrack", score: 0.312, color: "#728E9E", previewUrl: "https://p.scdn.co/mp3-preview/23f8b92a3bc2a2b44533aa08757c14ef35dea15d", example: "Brian Bennett \"Solstice\"", popularity: 100 },
      { slug: "focus", name: "focus", score: 0.312, color: "#2DAADA", previewUrl: "https://p.scdn.co/mp3-preview/2bc4e626b6ba72728b3e679a9a160418c931a5d9", example: "Vincent & A Secret \"Nature Is An Art\"", popularity: 103 },
      { slug: "solowave", name: "solo wave", score: 0.311, color: "#908928", previewUrl: "https://p.scdn.co/mp3-preview/2db132259d4e7ad516adc585933b85edd3ef0a89", example: "Paul Weller \"You Do Something To Me\"", popularity: 102 },
      { slug: "birminghamgrime", name: "birmingham grime", score: 0.304, color: "#B48518", previewUrl: "https://p.scdn.co/mp3-preview/24bff724783350d9631026421197eeead9325a3e", example: "Safone \"Still Got It\"", popularity: 102 },
      { slug: "dubpunk", name: "dub punk", score: 0.304, color: "#BD7130", previewUrl: "https://p.scdn.co/mp3-preview/bc329ae68a8478071e9a26d20af0b884ec3ed269", example: "Suicide Bid \"Like a Lion\"", popularity: 100 },
      { slug: "electronica", name: "electronica", score: 0.304, color: "#9F8A83", previewUrl: "https://p.scdn.co/mp3-preview/723823fc69400fdf4dd0ada971633170961b668e", example: "Caribou \"Can't Do Without You\"", popularity: 108 },
      { slug: "oi", name: "oi", score: 0.303, color: "#DE511B", previewUrl: "https://p.scdn.co/mp3-preview/82292036d4ee984afd4ca8df94d7752e79e05514", example: "The Last Resort \"You'll Never Get a Job\"", popularity: 101 },
      { slug: "ukmetalcore", name: "uk metalcore", score: 0.303, color: "#DD5A1D", previewUrl: "https://p.scdn.co/mp3-preview/d07d041e6882504c93433806e2adb9e50a919e1c", example: "While She Sleeps \"Silence Speaks\"", popularity: 105 },
      { slug: "britishfolk", name: "british folk", score: 0.302, color: "#579C1D", previewUrl: "https://p.scdn.co/mp3-preview/ed51c02cb2e8fc384dfc838869c9ec364d8eac3a", example: "Sandy Denny \"It'll Take A Long Time\"", popularity: 103 },
      { slug: "theme", name: "theme", score: 0.3, color: "#678C84", previewUrl: "https://p.scdn.co/mp3-preview/90b4dfb012aaaebaa1a08804a5eca952f6a5670e", example: "Peter Howell \"Doctor Who - Opening Theme (The Five Doctors Special Edition)\"", popularity: 102 },
      { slug: "minimaldubstep", name: "minimal dubstep", score: 0.298, color: "#AB909F", previewUrl: "https://p.scdn.co/mp3-preview/faa265779f1b10c909cf139b2d704799f2d75ab7", example: "Killawatt \"Tachi (Jibaro)\"", popularity: 100 },
      { slug: "classicprogressivehouse", name: "classic progressive house", score: 0.297, color: "#C36EB6", previewUrl: "https://p.scdn.co/mp3-preview/a6f3294089899cc97242f9460aaaea669566214e", example: "Bedrock \"Beautiful Strange - ambient mix\"", popularity: 101 },
      { slug: "chamberpsych", name: "chamber psych", score: 0.297, color: "#8C8E56", previewUrl: "https://p.scdn.co/mp3-preview/4fdea4bf38cc00b7f70a5723094ec031f964f09f", example: "Jane Weaver \"The Revolution of Super Visions\"", popularity: 101 },
      { slug: "raggajungle", name: "ragga jungle", score: 0.297, color: "#D4814C", previewUrl: "https://p.scdn.co/mp3-preview/985a81628db362ec86712d04aec8dfdebd88e0dd", example: "Benny Page \"Walk Like A Junglist\"", popularity: 101 },
      { slug: "ukdoommetal", name: "uk doom metal", score: 0.295, color: "#B36D65", previewUrl: "https://p.scdn.co/mp3-preview/7e6c349684540bd20f9b9812a32542f7218ea904", example: "Slomatics \"Seven Echoes\"", popularity: 103 },
      { slug: "britishpowermetal", name: "british power metal", score: 0.294, color: "#E4591C", previewUrl: "https://p.scdn.co/mp3-preview/5b55d3c860299f97ea1d78223858e7c00b9143c7", example: "Memories Of Old \"Some Day Soon\"", popularity: 101 },
      { slug: "popsoul", name: "pop soul", score: 0.294, color: "#88910C", previewUrl: "https://p.scdn.co/mp3-preview/3970f8df24bee0f6bbed7357e000d1b14e044628", example: "Emily King \"Distance\"", popularity: 108 },
      { slug: "progressiverock", name: "progressive rock", score: 0.292, color: "#957F3A", previewUrl: "https://p.scdn.co/mp3-preview/057d5caf3148d48d357f5cce33f1e01cf1de2a0a", example: "Steve Hackett \"Spectral Mornings - Remastered 2005\"", popularity: 108 },
      { slug: "modernmod", name: "modern mod", score: 0.292, color: "#BE7622", previewUrl: "https://p.scdn.co/mp3-preview/1bc0bb37e0e482c645bd18e6033a87cd2d8266f1", example: "Men Of North Country \"I'm Com'un Home (In the Morn'un)\"", popularity: 100 },
      { slug: "britishcountry", name: "british country", score: 0.29, color: "#869306", previewUrl: "https://p.scdn.co/mp3-preview/b7877bd0c57a78b4a0474aa02ccd993732d09234", example: "Jade Helliwell \"Smoke\"", popularity: 101 },
      { slug: "atmosphericdnb", name: "atmospheric dnb", score: 0.286, color: "#B888B9", previewUrl: "https://p.scdn.co/mp3-preview/c1ae236e82b162b34eeec782e616facc0122aa5e", example: "Seba \"Shades Of Me & You - Original Mix\"", popularity: 101 },
      { slug: "speedgarage", name: "speed garage", score: 0.286, color: "#C37665", previewUrl: "https://p.scdn.co/mp3-preview/60929a37eec5bd2729bdb8d0448d65de1d5e8fcb", example: "Ramsey & Fen \"Love Bug - Original Bump Mix\"", popularity: 101 },
      { slug: "deepgothicpostpunk", name: "deep gothic post-punk", score: 0.286, color: "#BF7761", previewUrl: "https://p.scdn.co/mp3-preview/ff2dc46e330ad14fa59e2a75ced0216f926c9128", example: "Dial M For Murder! \"Do You Think So? I Don't\"", popularity: 100 },
      { slug: "freakbeat", name: "freakbeat", score: 0.286, color: "#A67621", previewUrl: "https://p.scdn.co/mp3-preview/026c9d84eb7923568216b94934341ecdb610cc50", example: "The Smoke \"Wake Up Cherylina\"", popularity: 100 },
      { slug: "jumpup", name: "jump up", score: 0.283, color: "#E57675", previewUrl: "https://p.scdn.co/mp3-preview/d2e503a9a796a69fbf28def8f9154df76f49d326", example: "Majistrate \"Car Jackin - T95 Remix\"", popularity: 101 },
      { slug: "worldfusion", name: "world fusion", score: 0.283, color: "#938F79", previewUrl: "https://p.scdn.co/mp3-preview/905a7af67bc5238c4595609231586519445278cc", example: "Cheb i Sabbah \"Qalanderi\"", popularity: 101 },
      { slug: "modernjungle", name: "modern jungle", score: 0.281, color: "#CE82AB", previewUrl: "https://p.scdn.co/mp3-preview/e9b03109391d8c02258bf160504ee8468507b1fa", example: "Dwarde \"Inside of Me\"", popularity: 101 },
      { slug: "folktronica", name: "folktronica", score: 0.281, color: "#7C9168", previewUrl: "https://p.scdn.co/mp3-preview/e74ec75ff0500170375dc6fa0c2d1a48ea51fedd", example: "Colleen \"Soul Alphabet\"", popularity: 102 },
      { slug: "chillhouse", name: "chill house", score: 0.28, color: "#AB5D5B", previewUrl: "https://p.scdn.co/mp3-preview/384d17770032349d215edaf8b3771e9139349d8d", example: "BOURI \"Fall in Love\"", popularity: 106 },
      { slug: "hauntology", name: "hauntology", score: 0.277, color: "#7484A8", previewUrl: "https://p.scdn.co/mp3-preview/427b0819f97a4f8481c50540b857c8511705f023", example: "Pye Corner Audio \"Hollow Earth\"", popularity: 101 },
      { slug: "neurofunk", name: "neurofunk", score: 0.275, color: "#E379A0", previewUrl: "https://p.scdn.co/mp3-preview/fd146e39c31969b1a19cd3fae68a2a3d5711ef01", example: "Gridlok \"Germ - Misanthrop Remix\"", popularity: 101 },
      { slug: "boyband", name: "boy band", score: 0.273, color: "#AC8304", previewUrl: "https://p.scdn.co/mp3-preview/261d429233ad5f69295d41d5a7a115a9b79c59ef", example: "All-4-One \"I Swear\"", popularity: 111 },
      { slug: "drumfunk", name: "drumfunk", score: 0.273, color: "#C785BF", previewUrl: "https://p.scdn.co/mp3-preview/7e9a7478da219fb4a9ee89cc2b757185a61c248c", example: "Alaska \"Back From Eternity\"", popularity: 100 },
      { slug: "hiphouse", name: "hip house", score: 0.271, color: "#CD7743", previewUrl: "https://p.scdn.co/mp3-preview/82a1c5bc4cbf4aa75fe052a88c800f1096c0bf7b", example: "Technotronic \"Pump Up The Jam\"", popularity: 104 },
      { slug: "experimentalclub", name: "experimental club", score: 0.27, color: "#B57E91", previewUrl: "https://p.scdn.co/mp3-preview/86876efff8bc109a7db6a2e7514fa1f1d58bd298", example: "TSVI \"Darabukka\"", popularity: 100 },
      { slug: "slampoetry", name: "slam poetry", score: 0.269, color: "#767D09", previewUrl: "https://p.scdn.co/mp3-preview/0461f47ed2c43f81808f683d6170bb3c9c5261f5", example: "Phil Kaye \"Succulent\"", popularity: 100 },
      { slug: "house", name: "house", score: 0.269, color: "#CC806D", previewUrl: "https://p.scdn.co/mp3-preview/81e1063337ea616b86a2b74f559af056f0c36fd5", example: "MK \"Rhyme Dust\"", popularity: 112 },
      { slug: "afrobeats", name: "afrobeats", score: 0.268, color: "#B88906", previewUrl: "https://p.scdn.co/mp3-preview/d9b97825d2fd155ef58cc5d3693b6e3b09ca8b42", example: "Ice Prince \"KOLO (feat. Oxlade)\"", popularity: 112 },
      { slug: "classicaloboe", name: "classical oboe", score: 0.263, color: "#28A39F", previewUrl: "https://p.scdn.co/mp3-preview/22c4244e9efa343c15f1781d8995bac99096e04a", example: "Albrecht Mayer \"Trio Sonata for 2 Violins and Continuo in G Minor, HWV 393 \"Dresden\" No. 2: III. Largo (Arr. for Oboe, Violin, Harpsichord and Orchestra by Andreas Tarkmann)\"", popularity: 100 },
      { slug: "britishalternativerock", name: "british alternative rock", score: 0.262, color: "#C46E19", previewUrl: "https://p.scdn.co/mp3-preview/49c04f8ed7c97ad751b244032e441febf984fd7a", example: "Lower Than Atlantis \"I Would\"", popularity: 102 },
      { slug: "dancefloordnb", name: "dancefloor dnb", score: 0.259, color: "#DD8857", previewUrl: "https://p.scdn.co/mp3-preview/e25619800e14c95155196c092557548b30cf5627", example: "Ekko & Sidetrack \"Paper Birds\"", popularity: 104 },
      { slug: "vaporwave", name: "vaporwave", score: 0.257, color: "#9986A0", previewUrl: "https://p.scdn.co/mp3-preview/a6d292481ef04f263c5d2444f2cb33b45de42714", example: "회사AUTO \"Cryochamber\"", popularity: 102 },
      { slug: "symphonicrock", name: "symphonic rock", score: 0.257, color: "#8E8137", previewUrl: "https://p.scdn.co/mp3-preview/6edfb135549e2fc92671e8c8a4dd365155fa06ad", example: "Emerson, Lake & Palmer \"Lucky Man\"", popularity: 106 },
      { slug: "deconstructedclub", name: "deconstructed club", score: 0.257, color: "#9D8386", previewUrl: "https://p.scdn.co/mp3-preview/698ca2a78d701c6cf4bd598d417e5ec844f2dcab", example: "Toxe \"Be By The Sea\"", popularity: 101 },
      { slug: "downtempo", name: "downtempo", score: 0.257, color: "#9B8B78", previewUrl: "https://p.scdn.co/mp3-preview/f146deae97241ece5e4f6c08b9acc8404882f0f8", example: "Nightmares On Wax \"You Wish\"", popularity: 107 },
      { slug: "bassline", name: "bassline", score: 0.255, color: "#D07A5E", previewUrl: "https://p.scdn.co/mp3-preview/0a85ab01450883deb772c2338f736202382c0b6b", example: "Albzzy \"Houston\"", popularity: 102 },
      { slug: "beatboxing", name: "beatboxing", score: 0.25, color: "#A98035", previewUrl: "https://p.scdn.co/mp3-preview/c8bb8dd95354f0f1380a7e567789d725e7d09435", example: "Footboxg \"Steps of my journey\"", popularity: 100 },
      { slug: "hyperpop", name: "hyperpop", score: 0.25, color: "#A78D1C", previewUrl: "https://p.scdn.co/mp3-preview/6022f25ce023caaeb54df0e7d93bb26b59e0506b", example: "kmoe \"crush\"", popularity: 106 },
      { slug: "discohouse", name: "disco house", score: 0.25, color: "#CD7A5D", previewUrl: "https://p.scdn.co/mp3-preview/9c99487aeafe63788bdf8a698aa872419e13d56e", example: "The Shapeshifters \"Lola's Theme - Radio Edit\"", popularity: 104 },
      { slug: "purplesound", name: "purple sound", score: 0.25, color: "#AF8C85", previewUrl: "https://p.scdn.co/mp3-preview/87e7b6625909b6651690cf74c78a22cf818da5de", example: "Joker \"Midnight - Bassnectar Remix\"", popularity: 100 },
      { slug: "britishgrindcore", name: "british grindcore", score: 0.25, color: "#E42A83", previewUrl: "https://p.scdn.co/mp3-preview/ba5497a5e2267824a5a642722138325139cf235e", example: "Anaal Nathrakh \"Forward!\"", popularity: 100 },
    ],
  },
];

/** genre slug -> "The Sound of X" Spotify playlist id (from public/data/playlists.json). */
const FIXTURE_PLAYLISTS: Record<string, string> = {
  "rbfrancais": "2UOSW9qb7oKPK0myr9I7vE",
  "cloudrapfrancais": "6YZRIE6bklyIzsXA5QhlA6",
  "drillfrancais": "7ps4PEcNxt0xc1LN3rypdg",
  "rapfrancais": "0iWAjJOZQvLdbYeBDisvdT",
  "electropopfrancais": "2N3bqn8GZGY3WZqAMXENIf",
  "frenchtechno": "0eHVWJjMBIcxsdcgc6gtXt",
  "popurbaine": "21Le5iw1j6zgOMBtxioYfR",
  "frenchorchestra": "6tdOM6oZTKZc3vYXEtqNlA",
  "oldschoolrapfrancais": "5Bf10lAe8u4oiayBSDlqDM",
  "nouvellechansonfrancaise": "3oZK1D458xeFA0EVuAoesb",
  "frenchhiphop": "1Wc17kLi2R2EsIACx5ElYt",
  "newfrenchtouch": "7m1pFx600mZCOuIsOoEIZW",
  "musiqueancienne": "3dkvfaZqToI9kSpSDolutm",
  "rapcalme": "6fCJ2iyUhivh8ghIqBQ9Nr",
  "frenchclassicalpiano": "2KkLEZecIyFOblj7RdJQDI",
  "frenchindietronica": "2himelMaFON7yDwQf9P8Kq",
  "frenchrock": "6uL4zN0tryTmOsrhcknaIS",
  "frenchindiepop": "7pSUsof5crZi6c4k8Hun3q",
  "rapinde": "1DZCrKzfHHOUX82taVwX0s",
  "rapconscient": "3kYWjrbBEvI8n3bPI2ZRml",
  "frenchpsychedelic": "6J5kK4nUeKrVSGA63WVn5K",
  "rockalternatiffrancais": "3vjyDo80PnOOIAjaRLgQ41",
  "frenchpop": "03csHhetcFo29YHV4Z9A3g",
  "frenchmovietunes": "4XtqklANeRcUs9OYeasbxD",
  "frenchpostpunk": "00y5CS1HijU14hGpBeXfw8",
  "varietefrancaise": "0MtjpTQ7m7V5cVJrUqoB8H",
  "vintagechanson": "7HK1rSHqmljzL2E38Ih5ZP",
  "earlyfrenchpunk": "1W3oo9Lkf6svTwBfijAQdK",
  "yeye": "0HjnliL7S56u2t2sFW8gG7",
  "chanson": "6IyBSGUEuApnT6miXVlKLf",
  "frenchshoegaze": "1zUlfEkaAo7zS5TWEuHXz2",
  "frenchsynthpop": "767e9eYAfk4bApi2vMIK32",
  "frenchindiefolk": "4xsPUaS4EwvnxnOgU7AgOF",
  "comediemusicale": "00jq3BcNQsct8nHbaC5Utr",
  "frenchtechhouse": "0mAuWjb7YCXDfP1oaVTSDk",
  "zoukriddim": "6vkcfCa0G2qHz5CogrViSl",
  "hiphopexperimental": "5ZhhKHUMdcxbMXhFKEFVrP",
  "rapfrancaisnouvellevague": "2k8s1T3zBIerxsGyA3cFeV",
  "rockindependantfrancais": "752p1W4kvVSsrbESrs6iX3",
  "frenchreggae": "47v1NcKNyzVdhTWdCtl8HE",
  "frenchmetal": "6WUkO8l7dwfRtklnzNToRw",
  "filterhouse": "5oZMnQNApteFlWDTo0xrtb",
  "vintagefrenchelectronic": "2xnB7TJO3T8yTGwrRI98IO",
  "classicfrenchpop": "32oRpD9BYsQAGVvIDWKJnj",
  "frenchjazz": "0sbP0IrO1mrNWiKvuPzDRt",
  "frenchgaragerock": "5iOc0x0rzYpvshIYzaa15A",
  "frenchdnb": "3Dz0w0CGiJkHCpOKEISUeN",
  "frenchpunk": "55zQD9JY29hERJC2iLmacZ",
  "electrofox": "3oBf8kc02esfPC3PUuSZks",
  "frenchexperimentalrock": "1LIS1YWqU2NRSVl7aAINyv",
  "frenchfolkpop": "6X9nqrlhVwQT5EjQHRZxG7",
  "frenchpostrock": "66GxbkUX9OZikMgn338pz6",
  "destroytechno": "6nv9bEOb9PlCvhHthMKfwo",
  "dutchedm": "0DX9WVEaDkEiax6hcVqdaL",
  "dutchrappop": "3NxTF39nYRfSUx8Tc10nvA",
  "dutchhiphop": "6BXgKjKKHLt63XIEjs4WIx",
  "dutchsingersongwriter": "3F5jb4Sa56oBP6ZiuKPk4z",
  "dutchrb": "2KIAFjtQXFdsWTWDdanyQP",
  "dutchindie": "2pSeH1YQCSICs2knjs7e5o",
  "dutchtechhouse": "4hBx08ZvSe1OypE0PviYg0",
  "dutchmoombahton": "10LePyigDTDjghuJcNu92i",
  "nederreggae": "6ZO9vaSNCeyPKovoNLL8ov",
  "dutchindierock": "1v0tvgZsUlhoilou468HHW",
  "dutchdrill": "5Rw1qXvtuH9uqPp8XJAQWN",
  "dutchrock": "6GVUfirEB9jLZzk1lA7XZT",
  "dutchtrap": "0IdU45K5Xj2Y5uCYoeIBOZ",
  "dutchpop": "56vsjg8uIptImNUVOyXi5d",
  "nederpop": "4jad2Rm1ff78yGzm3XTZKC",
  "levenslied": "6ttzwuno3FKJSdGdtXM5IG",
  "dutchtrance": "2BPocNoK7QF8mRuTdRd2Ph",
  "vintagedutchpop": "0gJKJk0RtLI3DTT9OOyMow",
  "dutchexperimentalelectronic": "6iYnCaLRzrWmM2UyrkXEIA",
  "dutchblues": "50GKRGr7jwZY2ELJQ4F9NX",
  "dutchhouse": "2A2qSpDa4K8gD55D7sDJe7",
  "psychokore": "2CzS8nY6QhnbTdO6zhSOua",
  "ostrock": "7MVsQrHg0heIs7DiltoSdP",
  "deepeurohouse": "36ElXYG8xeWVQFuZr0Puvy",
  "germanclassicalpiano": "2kmpwFIajNRGX0F4s4TnaX",
  "germanrb": "4rkIxhozLZKLwSH2Fog0Mw",
  "germantechhouse": "13ShpIGoaxmzJ2l0vM8U8q",
  "germancloudrap": "1rL1br6e5ksgcTIkgRLEiF",
  "germanpop": "4pCmObKUeRQFFsF2nXu9t8",
  "germanhouse": "6Y3Aw2aBg0fnPRFAxp8apo",
  "germantechno": "1x7cCTGSYF2xYu1hWiPQWk",
  "germanpoprock": "3if1Yx0WjzvX38BG9ENRD9",
  "germandance": "0ociygIFg7QypC1T9v1g7x",
  "germanalternativerap": "3jzFKphMRkD5TLxOXlucXT",
  "germanundergroundrap": "2IcKLRiUHpjhMMubZqderY",
  "liedermacher": "2CUoWOcTZtUfKD1DeRFFcK",
  "germanelectronica": "3QZvuSCrACnSqpsEFaigEw",
  "germanindiepop": "53ORYkl8HFRtk3mm0t4pKD",
  "germandrill": "6khrBfCWyR4y6bHTZt7Qo9",
  "germantrap": "4hvpHorF4NBbh4XHXdeXYR",
  "frauenrap": "4OnbZkownuQYWGsJ3pvWxf",
  "ostschlager": "61zHBuk35iVMrausi25n3g",
  "antideutsche": "1C95qjZfG2de7TjBsedFzZ",
  "germanhiphop": "0N2gkh3nggtCtksCU2cSty",
  "modulartechno": "11INHOoPSND6WHVKGucguA",
  "rawtechno": "6qkA0ua0YWWSlJ0hUWZ1RY",
  "germanindierock": "12Mplc1KsXYz35MvysaJ02",
  "germanindiefolk": "1bx8VTvb9Thu8MWpnhuP6k",
  "schlager": "5GtYXXydQZxdFlkIIvCHBW",
  "germanrock": "4g8qRc8jVOv6bQc4ybb0rF",
  "deepgermanhiphop": "1p4L83YzPEhIPZHF94bJ7z",
  "germanindie": "4bpLvrAQpvWAZ9lJDDYfbl",
  "germanboombap": "4yxukBJleJySko2vU8I3Mz",
  "germandnb": "6R0fF4h0lHXU1xqcCzp9hd",
  "germanalternativerock": "0PjlGObsM3O3lx4FRZNIYL",
  "germanpostpunk": "5oz3BWXPGFwtM02PQxYVXt",
  "hardgroove": "5ajKYOk2XIo7vNiQWhrLgT",
  "classicschlager": "4bMTSiI4AC7Mp0TCOMis7A",
  "hardtechno": "4Np94khIq8LGHOfmysON8v",
  "experimentaltechno": "7mMkzbc7EHjOtaLiW0O3ya",
  "minimaltechno": "68uxlFAvnITCyQs0U8qr6n",
  "digitalhardcore": "2fqbzU1sBBZ3gW61Q7qYhp",
  "microhouse": "6FbDQuTcGT0IoZCtsbCISv",
  "okinawanpop": "064xurZvoAeKg63JmTAIDn",
  "londonrap": "2sAetSf2QJCdtJtEXi0MWR",
  "ukalternativepop": "5sD1aSVv0KWgbGHo8GYKMC",
  "londonindie": "68flNqi5a3bGzvTqpCkNZS",
  "ukchristianrap": "7uiDWyPL9wjqAeu0xizq1f",
  "ukdancehall": "0vcUt06PMmyZUJ9BlAu1Xp",
  "ukcontemporaryrb": "5kdP7VQedYdDzhTvfovu0u",
  "westend": "6lPEbS2LRB6eSYqUVU3PdL",
  "grime": "6tpwcBIh10DbSUksx3mRB5",
  "ukdrill": "685ydTa5UXcEU5NZbLJCy7",
  "chilldrill": "7EPz5p65YLw2YTfKhFGGZx",
  "afroswing": "5cxxxlEnpCUjwB3YdHMYEd",
  "ukalternativehiphop": "1KJB07h1cyZlw6I6sHAide",
  "ukhiphop": "4Ek92zIh4Sq5IVU9Mgv7d6",
  "ukpop": "0OGpuF8rnCzlcjJLsdywny",
  "ukgarage": "62PxpGVt45pYZ8O66VVZWP",
  "britishsoul": "4Ar1S6TuqmS0R2RV59AR1k",
  "britishblues": "5gYoPWpfoYkFxdS7a15WBO",
  "instrumentalgrime": "534dDLa6qUAXMp5paJfNbu",
  "ukfunky": "4lK54lu5nxD3iMlCXMIQwx",
  "britishsingersongwriter": "6lEM8mYvo3M5ntO3FAiIvt",
  "britishjazz": "0LCXuAqnGnHjIORznov5OB",
  "melodicdrill": "54z9sCdnMoFNmWuxczmEYW",
  "ukcontemporaryjazz": "5PbFpGjcgYEyyJvl6Z2wt4",
  "britishsoundtrack": "7jcM11GE25u4XbhzuU7wYv",
  "oldschoolukhiphop": "4ZtDa9oO5dpvF5L5dE977c",
  "ukpostpunkrevival": "4sFHOe1hDHoSURA28xL9SJ",
  "dub": "1nAMu3VI1913Bl8P6joGdE",
  "britishchoir": "06Bclwc54xNjzibZZKl6KX",
  "uknoiserock": "3mIhbXZ9SxkUok4IxLBxZk",
  "uktechhouse": "2dJiqY6e5cvgwc0GCkHX8W",
  "britishindierock": "0ARblR7ZK5o8QPd3dNnjqr",
  "ukgrevival": "2obhhKQ1mPxskpJOHSiurg",
  "pubrock": "05hKvjsFjE7g3Pnk7Wxvwe",
  "classicukpop": "1a8bmZL1UIDLb9XqSfgtws",
  "ukdance": "5kDzf9eWk24U16EBkTDdpb",
  "dreampunk": "6Bwx1zt2m1T6AC1fTFBFAY",
  "britishorchestra": "6Mo9RKaNJKLiaTwmEifJmh",
  "bigbeat": "370tEYE4lZui1vrufdq7xy",
  "musicaladvocacy": "2YO2pH8igKZ9bMbJ2kJGB9",
  "2step": "3YOSwaEFJsA3fbYH8lArkR",
  "ukhouse": "6MylRBnwQpJ7KlEnCQgSpd",
  "ukexperimentalelectronic": "7nC4B9gtrOBQ7aT1J7FiOt",
  "neosingersongwriter": "0BhYpMRb8Y8Qu76nu7gFmh",
  "talentshow": "1lMgl0D1HZVvtq16pB13ew",
  "ukreggae": "76KkfFSYNWSYHwnhRBxUDq",
  "britishinvasion": "4UptWIEPwIimCpCHayG4yZ",
  "channelislandsindie": "5vc8iHgY8M9XyaKFOfWIil",
  "britfunk": "4rAO16HPp9ZQZ4bvclqVWe",
  "brokenbeat": "1rnJHknpDL8e9EjJeI7d1V",
  "loversrock": "7KNEp9goFIQIuIwqFDFgTg",
  "europop": "4vuWieduKii4KZrUboVr9d",
  "drumandbass": "18b0DBiqVtRuj34OKPCgj6",
  "britishclassicalpiano": "1B6F2FbtDNniCVjROeU0ga",
  "britcore": "3Ku6x4O3yZobgHR8y6KSnq",
  "jungle": "35Ezi6bCni1zwVOW2rOWDj",
  "indieanthemfolk": "4Ub3q1CU9YGXR2bkJ4wKwe",
  "englishindierock": "5HyQ5GsKMRx7eTPoZyD7pu",
  "acidjazz": "7vyHBfRfPOT8Sxy87P5osJ",
  "lightmusic": "19Lk45ZXIYyC5ZGYqfTNCk",
  "weightless": "2xsh3XQTK8Dsi1rIu7vvi2",
  "classicdubstep": "6RXirPTvDSUPoh0y2Gpnse",
  "windensemble": "3cANCffSWFKbBFnMpDmsnj",
  "ukrockabilly": "2Irmgvta0tsUY1iKDxLrlq",
  "ukamericana": "1fy3ClO9H8sOTy5ij9H5DC",
  "ukdnb": "65UofZd1pC3HdvIXQzYC62",
  "newwave": "1ydxatu4wrujF0H2hGU8IR",
  "reggae": "0TcXdt4sbITbwCwwFbKYyd",
  "britishexperimental": "7yYi9aJirMqgnn5XlqOkZp",
  "britishcontemporaryclassical": "191fWkH2OE2jHsG0o2zxAP",
  "futuregarage": "62T9WUAB2E7Xw6PmHRSlaQ",
  "crankwave": "5Tx66vHN6dPYSg0AfhrVoH",
  "kentindie": "2b7FC4wx5lphMB4FKrx6aC",
  "deepgroovehouse": "7FAkb5HaFNBqFFVVGFvMTE",
  "experimentalfolk": "0CGco9gTEucsrVG65NV5yZ",
  "britishdanceband": "0siH6CPssx5JoGoqfz5ahx",
  "nuskoolbreaks": "6BfYBqrSm30CXrqFwecv5d",
  "britishcomedy": "6N4OIZFag86xkAX8mtAdgs",
  "classicbhangra": "7HprIEFoBD1U8U1RfYGagL",
  "hardvapour": "3uxKTCL9tzfBk4waAP3u9F",
  "indiejazz": "6LgnHN3mGCfSTnYy7Cd81C",
  "ukpostpunk": "0PdixUwE2t9E4ehH6TaTyi",
  "sophistipop": "18LufJPENHQkScaoTPZLAm",
  "breakbeat": "1yckyfEZtFkkq7UPXHbLwi",
  "dancehall": "4NWfwcqBdZ3wltgu3BESG7",
  "rootsreggae": "0cT7S92xSEh5wjPSSifu8I",
  "ukposthardcore": "13iX2jp2aqqMlnF9j81MbY",
  "ukstonerrock": "6D5Jw413HjEVU0GBcNUoXT",
  "ukdub": "73BLB2ZMlXTieOIXEeOVDY",
  "musichall": "4q7xAk1gn5lUI9X5YUXJXj",
  "britishindustrial": "2w6OEmFNpIydAbrB8m0DIX",
  "britpop": "5H4y9vLqOhWGn0xsExGxKb",
  "oldschoolbassline": "3Lp89wmns5SSt3U8wYWcK3",
  "minimaldnb": "3AvkIFxEK6Ay45wuqKuybJ",
  "modrevival": "3urA7iwGhdJZDHWic62XbG",
  "glamrock": "71LnSyxXMKcxgJSAhC1KDK",
  "ambienttrance": "4lFah00zj4wCnxf1rquFRA",
  "deeppunkrock": "1YhJWPt44wBUVMiioF1G4i",
  "protohyperpop": "79zqLVUohMiaACESaBfnBb",
  "indiesoul": "2I4WRSnG0wVgkbSasDUqKp",
  "militaryband": "0dHY01cuEZbyQ4Sy5x9qFd",
  "newrave": "3ZlEqn2WSADG2wVMPhKHsd",
  "britishdeathmetal": "0CxGe6CAsVFQ36LNkTA54T",
  "newromantic": "4c8FDUUCm33WYC9xztAGYT",
  "liquidfunk": "5mu96o6F1pWzA5C9R8LAOm",
  "nasheed": "4w35rvp0TynUWuQH8yL52d",
  "triphop": "2wrc23l7JdQVcpPIcDGaed",
  "artrock": "6PimpDQHW8sNtGfz1jDTAi",
  "dubreggae": "1cokzRjm0SxgXXjQaBPtEa",
  "ukbass": "0I8grtFFc4NxQ28GwWDCsW",
  "historicallyinformedperformance": "4j8LWu769e0bze06dcZV7W",
  "halftimednb": "6Ca1K6vxKnJovI06DkcIWb",
  "englishrenaissance": "2ikc7RM2cySIDipaP64KJq",
  "deepdnb": "5MB3Fi7uDmoOlZkyctKwNK",
  "ukdiypunk": "6m7ilZfojjvq5MaPmDOoDp",
  "spytrack": "0UPeXaFOc7K38kB3tWrg37",
  "focus": "6fzw3GiLktfRKczD6sl6mT",
  "solowave": "0Z8zRVOCexCTYHKBVLX3qo",
  "birminghamgrime": "6bRM5H6H9bkPMq3r6QRO1S",
  "dubpunk": "6ahLQVrRUieMfyUrOM6HKq",
  "electronica": "6I0NsYzfoj7yHXyvkZYoRx",
  "oi": "3mg8CrTTMG66HCzZroE6TD",
  "ukmetalcore": "65cw6LKvXQFFHR2iwNjZHY",
  "britishfolk": "1m7KQp2pFxqhVvXnde3nNe",
  "theme": "38KAIcOl7fuUVC3LP9vn6F",
  "minimaldubstep": "13RHTjcb4k36bQu0SiYq3w",
  "classicprogressivehouse": "7sbU5WLJxjZeBzFCF1HSHX",
  "chamberpsych": "6rirvdbul7rDunT5SP5F4m",
  "raggajungle": "1w8TCr2tpXhXXHLmYS5gkv",
  "ukdoommetal": "5FJqBWsK43TUQp0Jqzj0w1",
  "britishpowermetal": "3RXQ3Vu6OkKnehN0QE0H2F",
  "popsoul": "0ShRnc2cyEyxkLbtZC4Yim",
  "progressiverock": "1sYzsb7P37XzNZoUR2GGdm",
  "modernmod": "4sW1wJHqw9ji6cJ3dAs1vZ",
  "britishcountry": "45GY1sw2pj0LitunAGcMz6",
  "atmosphericdnb": "0HoHL9NCEDRhXdcHl7jfqF",
  "speedgarage": "74tAe4b6IqbWoEZPusHk5d",
  "deepgothicpostpunk": "0XnPl86ItWuB4Wcvb2qfC8",
  "freakbeat": "4XvaxZIdz8XNZqbckxbfYV",
  "jumpup": "11UvQwdCC7p4WoF9AyhIdq",
  "worldfusion": "0ECY6L3aZj4482LRSzr1C6",
  "modernjungle": "2GXoTvo5jfpD8h0qzAWvX0",
  "folktronica": "6JPd0xG3fBmhUSlxsTfPyW",
  "chillhouse": "5JbAFiiJ3NkrymbL3pv23b",
  "hauntology": "7yKED2Klt77liZOLVAwzma",
  "neurofunk": "4Pbi9IXKK2lD9VnHO2wGxO",
  "boyband": "5MqoSHN1RNzdKd5T1QCN8S",
  "drumfunk": "5i3nz8m7XR6D7PUoIchxW8",
  "hiphouse": "0CaVoV0ZC3aUxNSb8SoZVf",
  "experimentalclub": "5T4YDWRog093Kqv01WcM9H",
  "slampoetry": "02OGpAADCHQbMhxilfo320",
  "house": "6AzCASXpbvX5o3F8yaj1y0",
  "afrobeats": "1KEVi9iz4neinmHtysrz7A",
  "classicaloboe": "5lTiuwy0WagaU6DlDtiKqX",
  "britishalternativerock": "05orH2qSCaMxEhFeaND3Yh",
  "dancefloordnb": "0R4q3eZSSoSCLq7jNYeF5t",
  "vaporwave": "6R9NIMDGt0sK7k1EggBAhj",
  "symphonicrock": "7xy3Cy7QkWNgDjkntVvda8",
  "deconstructedclub": "3uwJeZkSKE219OiTdOV0b0",
  "downtempo": "5zxj55xrB53As97uvt5x8x",
  "bassline": "6FOwXg5jZLFmTSokaSrPRb",
  "beatboxing": "3i2uukD1MQx9nLVauaHgnG",
  "hyperpop": "7DrJ92Lc9UaVB1rKM2UGsg",
  "discohouse": "7tW3eTmzzYNNyEmi9qHdQC",
  "purplesound": "5ieddGiHAI6yCnafZgOT4m",
  "britishgrindcore": "7hPv9n2p7juD8FpGxnvQpX",
};

const playlistIdFor = (genreSlug: string): string | null =>
  FIXTURE_PLAYLISTS[genreSlug] ?? null;

const CITY_BY_SLUG = new Map(FIXTURE_CITIES.map(c => [c.slug, c]));

/** previewUrl -> `genre — example`, for the NowPlayingBar label. */
const LABEL_BY_URL = new Map<string, string>();
for (const c of FIXTURE_CITIES) {
  for (const g of c.genres) {
    if (g.previewUrl) LABEL_BY_URL.set(g.previewUrl, `${g.name} — ${g.example ?? c.name}`);
  }
}

/**
 * Stand-in for the real combo engine (which lives on `main`, off-limits here).
 * Same contract though: deterministic in `seed`, per-leg picks, plus a bridge
 * stop at each seam — enough to exercise every branch of ComboPlaylistView.
 */
function buildStops(legs: string[], seed: number): TripStop[] {
  let x = (seed * 2654435761) % 2147483647;
  const next = () => (x = (x * 48271) % 2147483647) / 2147483647;

  const stops: TripStop[] = [];
  legs.forEach((slug, legIndex) => {
    const city = CITY_BY_SLUG.get(slug);
    if (!city) return;

    const pool = city.genres.slice(0, Math.min(12, city.genres.length));
    const picks: CityGenre[] = [];
    const taken = new Set<string>();
    while (picks.length < Math.min(3, pool.length)) {
      const g = pool[Math.floor(next() * pool.length)];
      if (!taken.has(g.slug)) {
        taken.add(g.slug);
        picks.push(g);
      }
    }
    picks.sort((a, b) => b.score - a.score);

    for (const genre of picks) {
      stops.push({
        legIndex,
        citySlug: city.slug,
        cityName: city.name,
        genre,
        playlistId: playlistIdFor(genre.slug),
        isBridge: false,
      });
    }

    // Seam smoother: a mid-pack genre from the *next* city, played early.
    const nextCity = CITY_BY_SLUG.get(legs[legIndex + 1] ?? '');
    if (nextCity) {
      const genre = nextCity.genres[Math.min(nextCity.genres.length - 1, 1 + Math.floor(next() * 4))];
      stops.push({
        legIndex: legIndex + 1,
        citySlug: nextCity.slug,
        cityName: nextCity.name,
        genre,
        playlistId: playlistIdFor(genre.slug),
        isBridge: true,
      });
    }
  });
  return stops;
}

function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-14 first:mt-0">
      <div className="mb-4 border-b border-slate-800 pb-3">
        <h2 className="text-sm font-semibold tracking-[0.2em] text-slate-500 uppercase">{title}</h2>
        {note && <p className="mt-1 text-sm text-slate-500">{note}</p>}
      </div>
      {children}
    </section>
  );
}

export default function DevGallery() {
  const [legs, setLegs] = useState<string[]>(['paris', 'amsterdam', 'berlin']);
  const [emptyLegs, setEmptyLegs] = useState<string[]>([]);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [seed, setSeed] = useState(7);
  const [chipSelected, setChipSelected] = useState('frenchhiphop');

  const audioRef = useRef<HTMLAudioElement | null>(null);

  // The gallery plays previews for real — that is the only way to see the
  // NowPlayingBar and the chip ⏸ state behave together.
  useEffect(() => {
    const a = (audioRef.current ??= new Audio());
    const onEnd = () => setPlayingUrl(null);
    a.addEventListener('ended', onEnd);
    return () => {
      a.removeEventListener('ended', onEnd);
      a.pause();
    };
  }, []);

  useEffect(() => {
    const a = (audioRef.current ??= new Audio());
    if (playingUrl) {
      a.src = playingUrl;
      void a.play().catch(() => undefined);
    } else {
      a.pause();
    }
  }, [playingUrl]);

  const cityOptions = useMemo(
    () =>
      FIXTURE_CITIES.map(c => ({
        slug: c.slug,
        name: c.name,
        country: c.country,
        genreCount: c.genres.length,
      })),
    [],
  );

  const tripCities = useMemo(
    () => legs.map(s => CITY_BY_SLUG.get(s)).filter((c): c is City => Boolean(c)),
    [legs],
  );

  const stops = useMemo(() => buildStops(legs, seed), [legs, seed]);

  const paris = CITY_BY_SLUG.get('paris')!;
  const okinawa = CITY_BY_SLUG.get('okinawa')!;
  const london = CITY_BY_SLUG.get('london-england')!;
  const demoGenre = paris.genres.find(g => g.slug === 'frenchhiphop') ?? paris.genres[0];
  const noPreviewGenre: CityGenre = { ...paris.genres[2], previewUrl: null };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-950/90 px-6 py-6 backdrop-blur">
        <div className="mx-auto max-w-6xl">
          <p className="font-mono text-[10px] tracking-[0.3em] text-emerald-400 uppercase">
            TripTape · component gallery
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Dev Gallery</h1>
          <p className="mt-1 text-sm text-slate-400">
            Every component, wired to real everynoise rows. Fixtures:{' '}
            {FIXTURE_CITIES.map(c => `${c.name} (${c.genres.length})`).join(' · ')}
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pt-10 pb-32">
        <Panel
          title="1 · ItineraryBuilder"
          note="Type to search (↑/↓ to move, ↵ to add, ⌫ on an empty box removes the last stop). Chips reorder with ◀ ▶."
        >
          <ItineraryBuilder cities={cityOptions} search={q => cityOptions.filter(c => c.name.toLowerCase().includes(q.toLowerCase()))} legs={legs} onChange={setLegs} />
        </Panel>

        <Panel title="1b · ItineraryBuilder — empty state" note="Shows the suggested-trip shortcut.">
          <ItineraryBuilder cities={cityOptions} search={q => cityOptions.filter(c => c.name.toLowerCase().includes(q.toLowerCase()))} legs={emptyLegs} onChange={setEmptyLegs} />
        </Panel>

        <Panel
          title="2 + 3 · TripCarousel of CityCards"
          note="Snap-scrolls one leg at a time; arrows, dots, and ←/→ all drive it. Each CityCard picks its own genre for the embed."
        >
          {tripCities.length > 0 ? (
            <TripCarousel
              legLabels={tripCities.map(c => ({ city: c.name, country: c.country }))}
            >
              {tripCities.map(city => (
                <CityCard
                  key={city.slug}
                  city={city}
                  playingUrl={playingUrl}
                  onPlay={setPlayingUrl}
                  playlistIdFor={playlistIdFor}
                />
              ))}
            </TripCarousel>
          ) : (
            <p className="rounded-2xl border border-dashed border-slate-800 px-4 py-10 text-center text-sm text-slate-500">
              Add a city above to populate the carousel.
            </p>
          )}
        </Panel>

        <Panel
          title="3b · CityCard extremes"
          note="Okinawa has exactly one genre (no “show all”, no crowding). London has 165 (list scrolls, embed stays put)."
        >
          <div className="space-y-6">
            <CityCard
              city={okinawa}
              playingUrl={playingUrl}
              onPlay={setPlayingUrl}
              playlistIdFor={playlistIdFor}
            />
            <CityCard
              city={london}
              playingUrl={playingUrl}
              onPlay={setPlayingUrl}
              playlistIdFor={playlistIdFor}
            />
          </div>
        </Panel>

        <Panel
          title="4 · GenreChip states"
          note="Idle / selected / playing / no-preview (disabled). Colors are the raw everynoise hexes, lifted for contrast."
        >
          <div className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:grid-cols-2">
            {paris.genres.slice(0, 3).map(g => (
              <GenreChip
                key={g.slug}
                genre={g}
                selected={g.slug === chipSelected}
                playing={Boolean(g.previewUrl) && g.previewUrl === playingUrl}
                onSelect={() => setChipSelected(g.slug)}
                onPlay={() => setPlayingUrl(g.previewUrl === playingUrl ? null : g.previewUrl)}
              />
            ))}
            <GenreChip
              genre={noPreviewGenre}
              selected={false}
              playing={false}
              onSelect={() => setChipSelected(noPreviewGenre.slug)}
              onPlay={() => undefined}
            />
          </div>
        </Panel>

        <Panel
          title="5 · SpotifyEmbed"
          note="Left: a real playlist id. Right: the null-id fallback that links out to Spotify search."
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <SpotifyEmbed
                playlistId={playlistIdFor(demoGenre.slug)}
                genreName={demoGenre.name}
              />
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <SpotifyEmbed playlistId={null} genreName="okinawan pop" />
            </div>
          </div>
        </Panel>

        <Panel
          title="6 · ComboPlaylistView"
          note="Remix re-seeds the mix. Bridge rows carry the ⌁ marker; hover it for the explanation."
        >
          <ComboPlaylistView
            stops={stops}
            seed={seed}
            playingUrl={playingUrl}
            onPlay={setPlayingUrl}
            onRemix={() => setSeed(s => s + 1)}
            onPlayAll={() => {
              const first = stops.find(s => s.genre.previewUrl);
              setPlayingUrl(first?.genre.previewUrl ?? null);
            }}
          />
        </Panel>

        <Panel title="6b · ComboPlaylistView — empty" note="What an itinerary with no stops looks like.">
          <ComboPlaylistView
            stops={[]}
            seed={seed}
            playingUrl={playingUrl}
            onPlay={setPlayingUrl}
            onRemix={() => setSeed(s => s + 1)}
            onPlayAll={() => undefined}
          />
        </Panel>

        <Panel
          title="7 · NowPlayingBar"
          note="Pinned to the bottom of the viewport whenever something is playing — hit ▶ on any chip above."
        >
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <button
              type="button"
              onClick={() => setPlayingUrl(demoGenre.previewUrl)}
              className="cursor-pointer rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition duration-200 hover:bg-emerald-400"
            >
              ▶ Play “{demoGenre.name}”
            </button>
            <span className="text-sm text-slate-500">
              {playingUrl ? 'Bar is visible at the bottom →' : 'Bar is hidden (label is null).'}
            </span>
          </div>
        </Panel>
      </main>

      <NowPlayingBar
          state={{ url: 'https://example/preview.mp3', meta: { title: 'drill francais', subtitle: 'Norsacce Berlusconi "Phoenix"', cover: null, color: '#989303' }, paused: false, time: 12, duration: 30 }}
          onPauseResume={() => {}}
          onStop={() => {}}
        />
    </div>
  );
}
