import { lazyScreens } from '../../ui/lazyScreens';
import { loadOverlandScreens } from './loadOverlandScreens';

const lazyScreen = lazyScreens(loadOverlandScreens, 'the journey');

export const OverlandStartScreen = lazyScreen('Start');
export const OverlandScreen = lazyScreen('Play');
