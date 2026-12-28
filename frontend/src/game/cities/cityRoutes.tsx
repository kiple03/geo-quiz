import { lazyScreens } from '../../ui/lazyScreens';
import { loadCityScreens } from './loadCityScreens';

const lazyScreen = lazyScreens(loadCityScreens, 'the cities');

export const CityStartScreen = lazyScreen('Start');
export const CityScreen = lazyScreen('Play');
