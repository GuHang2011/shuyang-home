import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import cityView from './assets/login-shuyang/shuyang-city-view.jpg';
import riverside from './assets/login-shuyang/shuyang-riverside.jpg';
import highSchool from './assets/login-shuyang/shuyang-high-school.jpg';

export const loginScenes = [
  { id: 'riverside', title: '沭阳老沭河畔', creator: 'Sinopitt', source: 'https://commons.wikimedia.org/wiki/File:Shuyang_City_View_01.JPG', src: riverside, position: 'center 52%' },
  { id: 'city-view', title: '沭阳县城', creator: 'Sinopitt', source: 'https://commons.wikimedia.org/wiki/File:Shuyang_City_View_02.JPG', src: cityView, position: 'center 48%' },
  { id: 'high-school', title: '沭阳高级中学', creator: '毛达', source: 'https://commons.wikimedia.org/wiki/File:%E6%B1%9F%E8%8B%8F%E7%9C%81%E6%B2%AD%E9%98%B3%E9%AB%98%E7%BA%A7%E4%B8%AD%E5%AD%A6_-_panoramio.jpg', src: highSchool, position: 'center 48%' }
] as const;

/** Full screen login scenes. The same hook pauses in hidden/background views on all clients. */
export function useLoginScenery(getActive: () => boolean = () => true) {
  const index = ref(0), paused = ref(false), hidden = ref(false), reducedMotion = ref(false);
  const states = ref<Array<'pending' | 'loaded' | 'failed'>>(loginScenes.map(() => 'pending'));
  const available = computed(() => states.value.map(state => state === 'loaded'));
  const playing = computed(() => getActive() && !paused.value && !hidden.value && !reducedMotion.value);
  let timer: ReturnType<typeof setTimeout> | undefined, disposed = false;
  let motion: MediaQueryList | undefined;

  function clearTimer() { if (timer !== undefined) clearTimeout(timer);timer = undefined; }
  function nextLoaded(from: number): number {
    for (let offset = 1; offset <= loginScenes.length; offset++) {
      const candidate = (from + offset) % loginScenes.length;
      if (states.value[candidate] === 'loaded') return candidate;
    }
    return from;
  }
  function select(value: number) {
    const candidate = ((Math.trunc(value) % loginScenes.length) + loginScenes.length) % loginScenes.length;
    if (states.value[candidate] !== 'failed') index.value = candidate;
  }
  function loaded(value: number) {
    if (value < 0 || value >= loginScenes.length || states.value[value] === 'failed') return;
    states.value[value] = 'loaded';
    if (states.value[index.value] !== 'loaded') index.value = value;
  }
  function failed(value: number) {
    if (value < 0 || value >= loginScenes.length) return;
    states.value[value] = 'failed';
    if (index.value === value) index.value = nextLoaded(value);
  }
  function togglePause() { paused.value = !paused.value; }
  function schedule() {
    clearTimer();
    if (disposed || !playing.value || available.value.filter(Boolean).length < 2) return;
    timer = setTimeout(() => {
      const following = nextLoaded(index.value);
      if (following !== index.value) index.value = following;
    }, 7000);
  }
  function visibility() { hidden.value = typeof document !== 'undefined' && document.hidden; }
  function preference() { reducedMotion.value = !!motion?.matches; }
  watch([playing, index, () => available.value.filter(Boolean).length], schedule, { flush: 'sync' });
  onMounted(() => {
    if (typeof document !== 'undefined') { visibility();document.addEventListener('visibilitychange', visibility); }
    if (typeof window !== 'undefined' && window.matchMedia) {
      motion = window.matchMedia('(prefers-reduced-motion: reduce)');preference();
      if (motion.addEventListener) motion.addEventListener('change', preference);else motion.addListener?.(preference);
    }
    schedule();
  });
  onUnmounted(() => {
    disposed = true;clearTimer();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visibility);
    if (motion?.removeEventListener) motion.removeEventListener('change', preference);else motion?.removeListener?.(preference);
  });
  return { index, paused, playing, reducedMotion, available, select, togglePause, loaded, failed };
}
