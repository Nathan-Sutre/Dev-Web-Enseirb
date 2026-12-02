import express from 'express';
import {
    listGenres,
    listMovies,
    listSeries,
    listCatalog,
    randomSeries,
    randomMovies,
    randomCatalogItem,
    movieDetails,
    seriesDetails,
} from '../controllers/catalog.controller.js';

const router = express.Router();

router.get('/genres/:type', listGenres);
router.get('/films', listMovies);
router.get('/series', listSeries);
router.get('/catalog', listCatalog);
router.get('/series/random/10', randomSeries);
router.get('/films/random/10', randomMovies);
router.get('/catalog/random', randomCatalogItem);
router.get('/films/:id', movieDetails);
router.get('/series/:id', seriesDetails);

export default router;
