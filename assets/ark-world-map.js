/* ============ ARK v8.0 MODULAR ENGINE: VERCEL BFCM WORLD DOT-MATRIX + INTERACTIVE CITY HUBS + REAL OSM 3D SILHOUETTE ============ */
const ARK_NE_WORLD_DOTS_B64 = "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xOoBxioBx2oByKoByeoByyoBzGoBzZoBztoB0BoB0VoBMbomNDomNWomNqomN+omOSomOmomdQomdkomd3omeLomefomezomfHomfbomfvomgDomgXomgromg/omhTomhnomh7omiPomijomi3omjLomjeomjyomkGomkaomkuomlComlWomlqoml+ommSomm6omnOomniomn2omoKomoeomoxompFomptomqBomsNomshoms1omtJomtdomtxomuFomuYomusomvAomvUomvoomv8omwQomwkomw4omxMomxgomx0omyIomycomywomzEomzYomzsomz/om0Tom0nom07om1jomMmpMM6pMNOpMNipMN2pMOKpMOepMRmpMdepMdypMeGpMeapMeupMfCpMfWpMfqpMf+pMgSpMgmpMg6pMhOpMhipMh2pMiKpMiepMiypMjGpMjapMjupMkCpMkWpMkqpMk+pMlSpMlmpMl6pMmipMm2pMnKpMnepMnypMoGpMoapMoupMp+pMqSpMqmpMq6pMrOpMripMr2pMsKpMsepMsypMtGpMtapMtupMuCpMuWpMuqpMu+pMvSpMvmpMv6pMwOpMwipMw2pMxKpMxepMxypMyGpMyapMyupMzCpMzWpMzqpMz+pM0SpM0mpM06pM1OpML2pxMepxMypxNHpxNbpxNvpxODpxOXpxOrpxRfpxdupxeCpxeWpxeqpxe+pxfSpxfmpxf6pxgOpxgipxg2pxhKpxhepxhypxiGpxiapxivpxjDpxjXpxjrpxj/pxkTpxknpxk7pxlPpxljpxl3pxmfpxmzpxnHpxnbpxnvpxoEpxoYpxospxpopxp8pxqQpxqkpxq4pxrMpxrgpxr0pxsIpxscpxswpxtEpxtYpxttpxuBpxuVpxuppxu9pxvRpxvlpxv5pxwNpxwhpxw1pxxJpxxdpxxxpxyFpxyZpxytpxzCpxzWpxzqpxz+px0Spx0mpx06px1OpxLuqXMWqXMrqXM/qXNTqXNnqXN7qXOPqXOjqXO3qXRYqXeRqXelqXe6qXfOqXfiqXf2qXgKqXgeqXgyqXhGqXhbqXhvqXiDqXiXqXirqXi/qXjTqXjnqXj8qXkQqXkkqXk4qXlMqXlgqXl0qXmIqXmdqXmxqXnFqXnZqXntqXoBqXoVqXpSqXpmqXp6qXqOqXqiqXq2qXrKqXreqXrzqXsHqXsbqXsvqXtDqXtXqXtrqXt/qXuUqXuoqXu8qXvQqXvkqXv4qXwMqXwgqXw1qXxJqXxdqXxxqXyFqXyZqXytqXzBqXzWqXzqqXz+qX0SqX0mqX06qX1OqX1iqXL6q8MPq8Mjq8M3q8NLq8Nfq8N0q8OIq8Ocq8Owq8PEq8PYq8Ptq8QBq8QVq8Qpq8Q9q8RSq8eiq8e2q8fKq8feq8fyq8gGq8gbq8gvq8hDq8hXq8hrq8iAq8iUq8ioq8i8q8jlq8j5q8kNq8khq8k1q8lKq8leq8lyq8mGq8maq8muq8nDq8nXq8nrq8n/q8oTq8ooq8o8q8pQq8pkq8p4q8qNq8qhq8q1q8rJq8rdq8ryq8sGq8saq8suq8tCq8tWq8trq8t/q8uTq8unq8u7q8vQq8vkq8v4q8wMq8wgq8w1q8xJq8xdq8xxq8yFq8yZq8yuq8zCq8zWq8zqq8z+q80Tq80nq807q81Pq81jq8LeriLyriMHriMbriMvriNEriNYriNsriOAriOVriOpriO9riPRriPmriP6riQOriQiriQ3riRLriRfrieerieyrifGrifbrifvrigDrigYrigsrihArihUrihprih9riiRriilrij2rimYrimtrinBrinVrinqrin+rioSriomrio7ripPripjrip3riqMriqgriq0rirIrirdrirxrisFrisZrisuritCritWritrrit/riuTriunriu8rivQrivkriv4riwNriwhriw1rixJrixerixyriyGriyariyvrizDrizXrizrri0Ari0Uri0ori09ri1Rri3KriLCsHLWsHLrsHL/sHMTsHMosHM8sHNQsHNlsHN5sHONsHOisHO2sHPKsHPfsHPzsHQHsHQcsHQwsHREsHRZsHRtsHSBsHfDsHfYsHfssHgAsHgVsHgpsHg9sHhSsHhmsHmXsHmrsHnAsHnUsHnosHn9sHoRsHomsHo6sHpOsHpjsHp3sHqLsHqgsHq0sHrIsHrdsHrxsHsFsHsasHsusHtCsHtXsHtrsHt/sHuUsHuosHu8sHvRsHvlsHv5sHwOsHwisHw2sHxLsHxfsHxzsHyIsHycsHywsHzFsHzZsHztsH0CsH0WsH0qsH0/sH1TsH3hsH32sH4KsHKmstK6stLOstLjstL3stMMstMgstM1stNJstNdstNystOGstObstOvstPEstPYstPsstQBstQVstQqstQ+stRSstRnstR7stSQstfBstf+stgSstgnstg7sthQsthksth4stmrstm/stnUstnostn8stoRstolsto6stpOstpistp3stqLstqgstq0strJstrdstrxstsGstsastsvsttDsttYsttsstuAstuVstupstu+stvSstvmstv7stwPstwkstw4stxNstxhstx1styKstyestyzstzHstzbstzwst0Est0Zst0tst1Cst2ost28st4Ost4ist43stKetSKytSLHtSLbtSLwtSMEtSMZtSMttSNCtSNWtSNrtSN/tSOUtSOotSO9tSPRtSPmtSP6tSQPtSQjtSQ4tSRMtSRhtSR1tSSKtSeqtSe+tSfTtSfntSigtSkGtSlEtSlYtSlttSmBtSmWtSmqtSm/tSnTtSnotSn8tSoRtSoltSp3tSqMtSqgtSq1tSrJtSretSrytSsHtSsbtSswtStEtStZtStutSuCtSuXtSurtSvAtSvUtSvptSv9tSwStSwmtSw7tSxPtSxktSx4tSyNtSyhtSy2tSzKtSzftSzztS0ItS0ctS0xtS1FtS1atS1utS2stS4ntS47tSKBt4KWt4Kqt4K/t4LUt4Lot4L9t4MRt4Mmt4M7t4NPt4Nkt4N4t4ONt4Oit4O2t4PLt4Pft4P0t4QJt4Qdt4Qyt4RGt4Rbt4Rwt4SEt4SZt4eot4e8t4fRt4flt4f6t4jxt4kGt4lEt4lYt4ltt4mBt4mWt4mrt4m/t4nUt4not4n9t4oSt4omt4pkt4p5t4qNt4qit4q2t4rLt4rgt4r0t4sJt4sdt4syt4tGt4tbt4twt4uEt4uZt4utt4vCt4vXt4vrt4wAt4wUt4wpt4w+t4xSt4xnt4x7t4yQt4ylt4y5t4zOt4zit4z3t40Mt40gt401t42ct45Bt4KOudKjudK3udLMudLhudL1udMKudMfudMzudNIudNdudNyudOGudObudOwudPEudPZudPuudQCudQXudQsudRBudRVudRqudR/udSTudSoudS9udemude6udfPudfkudf5udhgudizudjIudjcudjxudkGudkvudlYudltudmCudmWudmrudnAudnVudnpudn+udoTudonudp6udqPudqkudq4udrNudriudr2udsLudsguds0udtJudteudtzuduHuducuduxudvFudvaudvvudwDudwYudwtudxBudxWudxrudyAudyUudypudy+udzSudznudz8ud0Qud0lud06ud1Pud14ud2Nud2hud22ud5HudKGvDKbvDKwvDLEvDLZvDLuvDMDvDMYvDMsvDNBvDNWvDNrvDOAvDOUvDOpvDO+vDPTvDPovDP8vDQRvDQmvDQ7vDRQvDRkvDR5vDSOvDSjvDS4vDTMvDekvDe5vDfOvDfjvDf4vDgMvDghvDiJvDievDjcvDjxvDkGvDkbvDkwvDnrvDoAvDoUvDpovDp8vDqRvDqmvDq7vDrQvDrkvDr5vDsOvDsjvDs4vDtMvDthvDt2vDuLvDugvDu0vDvJvDvevDvzvDwIvDwcvDwxvDxGvDxbvDxwvDyEvDyZvDyuvDzDvDzYvDzsvD0BvD0WvD0rvD1AvD1UvD1pvD1+vD2TvD2ovD28vD45vDJ+voKTvoKovoK9voLSvoLnvoL8voMRvoMmvoM6voNPvoNkvoN5voOOvoOjvoO4voPNvoPivoP3voQMvoQgvoQ1voRKvoRfvoR0voSJvoSevoSzvoTIvoTdvoUbvof3vogMvoghvog2vohLvoh1voiJvoizvojIvojdvojyvokHvokcvokxvonDvonYvontvooCvooXvopVvopqvop/voqUvoqpvoq+vorTvorovor9vosSvosmvos7votQvotlvot6vouPvoukvou5vovOvovjvov4vowMvowhvow2voxLvoxgvox1voyKvoyfvoy0vozJvozevozyvo0Hvo0cvo0xvo1Gvo1bvo1wvo2Fvo2avo2vvo3Dvo3Yvo3tvo4Cvo5Wvo5rvoKMwOKhwOK2wOLLwOLgwOL1wOMKwOMfwOM0wONJwONewONzwOOIwOOdwOOywOPHwOPcwOPxwOQGwOQbwOQwwORFwORawORvwOSEwOSZwOSuwOTDwOTYwOTtwOUCwOUXwOUswOVBwOf3wOgMwOghwOg2wOhLwOhgwOh1wOiKwOifwOi0wOjJwOjewOjzwOkIwOkdwOkywOlHwOmGwOmwwOnFwOnawOnvwOoEwOoawOpuwOqDwOqYwOqtwOrCwOrXwOrswOsBwOsWwOsrwOtAwOtVwOtqwOt/wOuUwOupwOu+wOvTwOvowOv9wOwSwOwnwOw8wOxRwOxmwOx7wOyQwOylwOy6wOzPwOzkwOz5wO0OwO0jwO04wO1NwO1iwO13wO2MwO2hwO22wO3LwO3hwO32wO4LwOKEw0KZw0Kuw0LDw0LYw0Luw0MDw0MYw0Mtw0NCw0NXw0Nsw0OCw0OXw0Osw0PBw0PWw0Prw0QAw0QWw0Qrw0RAw0RVw0Rqw0R/w0SUw0Sqw0S/w0TUw0Tpw0T+w0UTw0Wnw0f3w0gMw0giw0g3w0hMw0hhw0h2w0iLw0igw0i2w0jLw0jgw0j1w0kKw0kfw0k0w0lKw0lfw0l0w0mJw0mew0mzw0nIw0new0nzw0oIw0odw0oyw0pHw0pcw0pyw0qHw0qcw0qxw0rGw0rbw0rww0sGw0sbw0sww0tFw0taw0tvw0uEw0uaw0uvw0vEw0vZw0vuw0wDw0wYw0wuw0xDw0xYw0xtw0yCw0yXw0ysw0zCw0zXw0zsw00Bw00Ww00rw01Aw01Ww01rw02Aw02Vw02qw02/w03Uw03qw03/w04Uw04pw05Tw0J8xZKSxZKnxZK8xZLRxZLnxZL8xZMRxZMmxZM8xZNRxZNmxZN8xZORxZOmxZO7xZPRxZPmxZP7xZQQxZQmxZQ7xZRQxZRmxZR7xZSQxZSlxZS7xZTQxZTlxZUQxZVlxZV6xZWPxZf4xZgNxZgjxZg4xZhNxZhixZh4xZiNxZiixZi4xZjNxZjixZj3xZkNxZkixZk3xZlMxZlixZl3xZmMxZmhxZm3xZnMxZnhxZn3xZoMxZohxZo2xZpMxZphxZp2xZqLxZqhxZq2xZrLxZrhxZr2xZsLxZsgxZs2xZtLxZtgxZt1xZuLxZugxZu1xZvKxZvgxZv1xZwKxZwgxZw1xZxKxZxfxZx1xZyKxZyfxZy0xZzKxZzfxZz0xZ0KxZ0fxZ00xZ1JxZ1fxZ10xZ2JxZ2exZ20xZ3JxZ3exZ3zxZ4JxZ4exZ4zxZJ1x/KKx/Kgx/K1x/LKx/Lgx/L1x/MLx/Mgx/M1x/NLx/Ngx/N2x/OLx/Ogx/O2x/PLx/Phx/P2x/QLx/Qhx/Q2x/RMx/Rhx/R2x/SMx/Shx/S3x/TMx/Thx/T3x/UMx/Uix/U3x/VMx/V3x/fPx/fkx/gkx/g6x/hPx/hkx/h6x/iPx/ilx/i6x/jPx/jlx/j6x/kQx/klx/k6x/lQx/llx/l7x/mQx/mlx/m7x/nQx/nmx/n7x/oQx/omx/o7x/pRx/pmx/p7x/qRx/qmx/q8x/rRx/rmx/r8x/sRx/snx/s8x/tRx/tnx/t8x/uSx/unx/u8x/vSx/vnx/v9x/wSx/wox/w9x/xSx/xox/x9x/yTx/yox/y9x/zTx/zox/z+x/0Tx/0ox/0+x/1Tx/1px/1+x/2Tx/2px/2+x/3Ux/3px/3+x/4Ux/4px/5Ux/JYykJtykKDykKYykKuykLDykLZykLuykMEykMaykMvykNFykNaykNwykOFykObykOwykPGykPbykPxykQHykQcykQyykRHykRdykSIykSdykSzykTIykTeykT0ykUJykUfykU0ykVKykVfykV1ykelykfQykfmykf7ykgRykg8ykhRykhnykh8ykiSykinyki9ykjTykjoykj+ykkTykkpykk+yklUyklpykl/ykmUykmqyknAyknVyknrykoAykoWykorykpBykpWykpsykqBykqXykqtykrCykrYykrtyksDyksYyksuyktDyktZyktuykuEykuaykuvykvFykvaykvwykwFykwbykwwykxGykxbykxxykyGykycykyyykzHykzdykzyyk0Iyk0dyk0zyk1Iyk1eyk1zyk2Jyk2fyk20yk3Kyk3fyk31yk4Kyk4gyk41yk5Lyk73ykI6zKJQzKJmzKJ7zKKRzKKnzKK8zKLSzKLozKL+zKMTzKMpzKM/zKNUzKNqzKOAzKOVzKOrzKPBzKPWzKPszKQCzKQYzKQtzKRDzKSEzKSazKSvzKTFzKTbzKTwzKUGzKUczKUyzKVHzKVdzKVzzKenzKfozKf9zKhqzKiAzKiVzKirzKjBzKjWzKjszKkCzKkXzKktzKlDzKlYzKluzKmEzKmazKmvzKnFzKnbzKnwzKoGzKoczKoxzKpHzKpdzKpyzKqIzKqezKq0zKrJzKrfzKr1zKsKzKsgzKs2zKtLzKthzKt3zKuMzKuizKu4zKvOzKvjzKv5zKwPzKwkzKw6zKxQzKxlzKx7zKyRzKymzKy8zKzSzKzozKz9zK0TzK0pzK0+zK1UzK1qzK1/zK2VzK2rzK3AzK3WzK3szK4CzK4XzK4tzK7wzK8GzK8czKDVzvIzzvJIzvJezvJ0zvKKzvKgzvK2zvLLzvLhzvL3zvMNzvMjzvM5zvNPzvNkzvN6zvOQzvOmzvO8zvPSzvPozvP9zvQTzvQpzvSWzvSszvTCzvTYzvTuzvUEzvUZzvUvzvVFzvfVzvfqzvhtzviDzviZzvjxzvkGzvkczvkyzvlIzvlezvl0zvmKzvmfzvm1zvnLzvnhzvn3zvoNzvoizvo4zvpOzvpkzvp6zvqQzvqmzvq7zvrRzvrnzvr9zvsTzvspzvs+zvtUzvtqzvuAzvuWzvuszvvCzvvXzvvtzvwDzvwZzvwvzvxFzvxbzvxwzvyGzvyczvyyzvzIzvzezvzzzv0Jzv0fzv01zv1Lzv1hzv13zv2Mzv2izv24zv3Ozv3kzv36zv4Pzv7qzv8Azv8Wzv8szvD30VEj0VIV0VIr0VJB0VJX0VJt0VKD0VKZ0VKv0VLF0VLb0VLx0VMH0VMd0VMz0VNJ0VNf0VN10VOL0VOh0VO30VPN0VPj0VP50VSp0VS/0VTV0VTr0VUB0VUX0VUt0VfC0VfY0Vhy0ViI0Vie0Vi00Vj20Vki0Vk40VlO0Vlk0Vl60VmQ0Vmm0Vm80VnS0Vno0Vn+0VoU0Voq0VpA0VpW0Vps0VqC0VqY0Vqu0VrE0Vra0Vrw0VsG0Vsc0Vsy0VtI0Vte0Vt00VuK0Vug0Vu20VvM0Vvi0Vv40VwO0Vwk0Vw60VxQ0Vxm0Vx80VyS0Vyo0Vy+0VzU0Vzq0V0A0V0W0V0s0V1C0V1Y0V1u0V2E0V2a0V2w0V3G0V3d0V3z0V4J0V4f0V770V8R0V8n0V890VDW06Ds06EZ06Ev06Hg06H306IN06Ij06I506JP06Jm06J806KS06Ko06K+06LU06Lr06MB06MX06Mt06ND06Na06Nw06OG06Oc06Oy06PI06SQ06Sm06S906TT06Tp06UV06Ur06hK06hg06iN06ij06i506kS06ko06k+06lU06lr06mB06mX06mt06nD06na06nw06oG06oc06oy06pI06pf06p106qL06qh06q306rO06rk06r606sQ06sm06s906tT06tp06t/06uV06ur06vC06vY06vu06wE06wa06wx06xH06xd06xz06yJ06yf06y206zM06zi06z4060O060l0607061R061n0619062U062q063A063W063s064C064Z064v065F068j068506C11gDM1gDi1gD41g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";

const bfcmMap = {
  raf: 0,
  built: false,
  running: false,
  W: 0,
  H: 0,
  dpr: 1,
  lastTs: 0,
  landCount: 0,
  landLng: null,
  landLat: null,
  landFade: null,
  cityLights: [],
  chromBlooms: [],
  streaks: [],
  beacons: [],
  cityHubs: [],
  hoveredHub: null,
  panLng: 0,
  velLng: 0,
  // Zoomed 3D City + Real OSM Street/Building Silhouette
  cityScene: null,
  osmCache: {},
  cityYaw: 0.62,
  cityPitch: 0.44,
  cityVelYaw: 0,
  // Pointer state
  dragging: false,
  dragMoved: false,
  dragStartX: 0,
  dragStartY: 0,
  dragLastX: 0,
  dragLastY: 0,
  hoveredBeacon: null,
  highlightedEmpIdx: -1,
  // Zoom state ('idle' | 'in' | 'locked' | 'out')
  zoomMode: 'idle',
  zoomStartTs: 0,
  zoomDurMs: 1220,
  targetLatDeg: -23.6639,
  targetLngDeg: -46.5383,
  zoomEmp: null,
  stageMounted: false,
  rightViewMode: 'globe',
  acItems: [],
  acIndex: -1
};

function bfcmHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function bfcmSmoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function bfcmWrapLngDiff(lngDeg, centerLng) {
  let d = lngDeg - centerLng;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function bfcmMakeCam(ex, ey, ez, tx, ty, tz, fovScale, cx, cy) {
  let fx = tx - ex, fy = ty - ey, fz = tz - ez;
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; rz /= rl;
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  return { ex, ey, ez, fx, fy, fz, rx, ry, rz, ux, uy, uz, fovScale, cx, cy };
}

function bfcmProject(cam, wx, wy, wz) {
  const dx = wx - cam.ex, dy = wy - cam.ey, dz = wz - cam.ez;
  const cz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
  if (cz <= 0.04) return null;
  const cxp = dx * cam.rx + dy * cam.ry + dz * cam.rz;
  const cyp = dx * cam.ux + dy * cam.uy + dz * cam.uz;
  const inv = cam.fovScale / cz;
  return { x: cam.cx + cxp * inv, y: cam.cy - cyp * inv, z: cz, s: inv };
}

function bfcmDotWorldNorm(lngDeg, latDeg, panLng) {
  const dLng = bfcmWrapLngDiff(lngDeg, 10 + (panLng || 0));
  const u = dLng / 180.0;
  const latN = latDeg / 90.0;
  const xScale = Math.sqrt(Math.max(0.42, 1.0 - 0.50 * latN * latN));
  const nx = u * xScale;
  const ny = -((latDeg - 13.0) / 72.0) + 0.064 * nx * nx;
  return { nx, ny, dLng };
}

function buildBfcmMapData() {
  // 1. Decode 4,906 uniform Natural Earth 110m continent dots
  const binStr = atob(ARK_NE_WORLD_DOTS_B64);
  const nLand = Math.floor(binStr.length / 3);
  bfcmMap.landCount = nLand;
  bfcmMap.landLng = new Float32Array(nLand);
  bfcmMap.landLat = new Float32Array(nLand);
  bfcmMap.landFade = new Float32Array(nLand);
  for (let i = 0; i < nLand; i++) {
    const b0 = binStr.charCodeAt(i * 3);
    const b1 = binStr.charCodeAt(i * 3 + 1);
    const b2 = binStr.charCodeAt(i * 3 + 2);
    const qlng = (b0 << 4) | (b1 >> 4);
    const qlat = ((b1 & 0xF) << 8) | b2;
    const lng = (qlng / 4095) * 360 - 180;
    const lat = (qlat / 4095) * 180 - 90;
    bfcmMap.landLng[i] = lng;
    bfcmMap.landLat[i] = lat;
    const edgeLat = lat > 58 ? Math.max(0.48, 1 - (lat - 58) / 36) : 1.0;
    const edgeEast = lng > 105 && lat > 48 ? 0.65 : 1.0;
    bfcmMap.landFade[i] = edgeLat * edgeEast;
  }

  // 2. Organic NASA/Vercel-style Starfield City-Light Luminance across the 4,906 Natural Earth dots
  const corridors = [
    [39.5,  -77.0,  7.0, 10.5, 1.15, -1],
    [34.5,  -85.0,  6.5, 10.0, 0.98, -1],
    [41.0,  -89.0,  6.5, 11.5, 0.95, -1],
    [32.5,  -97.5,  6.0,  8.5, 0.90, -1],
    [36.5, -118.5,  7.5,  6.0, 0.96, -1],
    [46.0, -121.0,  4.5,  6.0, 0.72, -1],
    [44.5,  -76.0,  3.5,  8.0, 0.78, -1],
    [20.5, -100.5,  5.5,  6.5, 0.80, -1],
    [-22.5, -46.5,  5.8,  5.8, 1.08,  1],
    [-28.0, -51.0,  5.5,  5.2, 0.90,  1],
    [-34.5, -58.5,  4.5,  5.5, 0.88,  1],
    [-10.5, -37.5,  6.5,  4.2, 0.74,  1],
    [4.5,   -74.5,  6.0,  5.0, 0.76, -1],
    [-13.0, -76.0,  6.0,  3.8, 0.58, -1],
    [-33.5, -71.0,  4.5,  3.2, 0.70, -1],
    [51.0,    2.5,  6.5,  9.5, 1.12,  1],
    [46.5,   11.5,  6.0,  9.5, 1.02,  1],
    [40.5,   -4.0,  4.5,  6.5, 0.82, -1],
    [52.5,   20.5,  5.5,  8.5, 0.85,  1],
    [59.5,   16.5,  5.0,  8.5, 0.74,  1],
    [41.0,   28.5,  4.8,  7.5, 0.80,  1],
    [55.5,   38.5,  5.5,  8.5, 0.65,  1],
    [30.5,   32.5,  5.0,  6.5, 0.76,  1],
    [25.5,   52.0,  5.5,  7.5, 0.72,  1],
    [34.0,   -3.0,  3.5,  7.0, 0.56, -1],
    [6.5,     3.5,  4.5,  7.5, 0.62, -1],
    [-2.0,   35.5,  5.5,  5.5, 0.54,  1],
    [-27.5,  25.5,  5.5,  6.0, 0.72,  1],
    [22.5,   77.5,  8.5,  9.5, 0.86,  1],
    [15.0,  102.5,  7.0,  7.0, 0.66,  1],
    [1.5,   104.5,  5.0,  6.5, 0.74,  1],
    [28.5,  116.5,  8.5,  8.5, 0.76,  1],
    [36.5,  128.0,  4.0,  4.0, 0.78,  1],
    [36.0,  138.5,  4.5,  4.5, 0.90,  1],
    [-34.0, 148.5,  5.5,  6.5, 0.82,  1],
    [-38.5, 174.5,  4.5,  4.0, 0.74,  1]
  ];

  const cityLights = [];
  const streaks = [];
  for (let i = 0; i < nLand; i++) {
    const lat = bfcmMap.landLat[i];
    const lng = bfcmMap.landLng[i];
    let heat = 0, bestDir = 1, bestC = 0;
    for (let c = 0; c < corridors.length; c++) {
      const [cLat, cLng, sLat, sLng, w, dir] = corridors[c];
      const dLat = (lat - cLat) / sLat;
      const dLng = (lng - cLng) / sLng;
      const d2 = dLat * dLat + dLng * dLng;
      if (d2 < 3.6) {
        const val = w * Math.exp(-d2 * 1.15);
        heat += val;
        if (val > bestC) { bestC = val; bestDir = dir; }
      }
    }
    if (heat > 0.14) {
      const h1 = bfcmHash(`dl-${i}-a`);
      const h2 = bfcmHash(`dl-${i}-b`);
      const h3 = bfcmHash(`dl-${i}-c`);
      const sparkle = Math.min(1.0, heat * (0.42 + h1 * 0.95));
      if (sparkle > 0.28) {
        cityLights.push({
          lat: lat + (h2 - 0.5) * 0.65,
          lng: lng + (h3 - 0.5) * 0.75,
          intensity: sparkle,
          phase: h2 * Math.PI * 2,
          isCore: sparkle > 0.76 && h1 > 0.58,
          warm: h3 > 0.86 ? 1 : 0
        });
        if (heat > 0.65 && h2 > 0.35) {
          cityLights.push({
            lat: lat + (h3 - 0.5) * 1.15,
            lng: lng + (h1 - 0.5) * 1.35,
            intensity: Math.min(1.0, sparkle * (0.55 + h3 * 0.55)),
            phase: h1 * Math.PI * 2,
            isCore: sparkle > 0.84 && h3 > 0.72,
            warm: 0
          });
        }
        if (sparkle > 0.80 && h1 > 0.87) {
          streaks.push({
            lat, lng,
            dir: bestDir,
            len: 22 + h2 * 38,
            alpha: 0.11 + (sparkle - 0.75) * 0.36,
            phase: h3 * Math.PI * 2
          });
        }
      }
    }
  }
  bfcmMap.cityLights = cityLights;
  bfcmMap.streaks = streaks;

  // 3. Subtle iridescent blue-violet / rose peak chromatic blooms
  bfcmMap.chromBlooms = [
    { lat: 39.2,  lng: -76.8, r: 58, blue: 0.34, rose: 0.22 },
    { lat: 49.5,  lng:   5.5, r: 46, blue: 0.14, rose: 0.06 },
    { lat: -23.5, lng: -46.5, r: 44, blue: 0.22, rose: 0.13 }
  ];

  // 4. Interactive Brazilian City Hubs (hover preview + click to filter Home cards!)
  const byCity = {};
  (DATA?.emps || []).forEach((emp, idx) => {
    const c = (emp.cidade || 'Santo André').trim();
    if (!byCity[c]) byCity[c] = { cidade: c, count: 0, pm2Sum: 0, firstEmp: emp, firstIdx: idx };
    byCity[c].count += 1;
    byCity[c].pm2Sum += (emp.pm2 || 9000);
  });
  const hubOffsets = {
    'Santo André': { lat: -23.7, lng: -45.6 },
    'São Paulo': { lat: -21.8, lng: -47.9 },
    'São Caetano do Sul': { lat: -25.1, lng: -48.1 },
    'São Bernardo do Campo': { lat: -26.2, lng: -45.8 }
  };
  bfcmMap.cityHubs = Object.values(byCity).map((h, i) => {
    const ll = hubOffsets[h.cidade] || (typeof resolvePropertyLatLng === 'function' ? resolvePropertyLatLng(h.firstEmp) : { lat: -23.66, lng: -46.54 });
    return {
      ...h,
      avgPm2: Math.round(h.pm2Sum / Math.max(1, h.count)),
      lat: ll.lat,
      lng: ll.lng,
      phase: i * 0.9
    };
  });

  // 5. Featured property beacons
  const beacons = [];
  const items = (typeof NETFLIX_HOME_RAILS !== 'undefined' && NETFLIX_HOME_RAILS[0]) ? NETFLIX_HOME_RAILS[0].items : [];
  items.forEach((it, idx) => {
    const hit = typeof findCatalogEmp === 'function' ? findCatalogEmp(it.match) : null;
    if (!hit || !hit.emp) return;
    const ll = typeof resolvePropertyLatLng === 'function' ? resolvePropertyLatLng(hit.emp) : { lat: -23.6639, lng: -46.5383 };
    const jitterLat = (bfcmHash('jlat' + idx) - 0.5) * 2.2;
    const jitterLng = (bfcmHash('jlng' + idx) - 0.5) * 2.8;
    beacons.push({
      empIdx: hit.idx,
      emp: hit.emp,
      lat: ll.lat + jitterLat,
      lng: ll.lng + jitterLng,
      rawLat: ll.lat,
      rawLng: ll.lng,
      phase: idx * 0.55
    });
  });
  bfcmMap.beacons = beacons;

  // 6. One glowing point per analysed property, scattered around its city hub
  const hubByCity = {};
  bfcmMap.cityHubs.forEach(h => { hubByCity[h.cidade] = h; });
  bfcmMap.propDots = (DATA?.emps || []).map((emp, idx) => {
    const h = hubByCity[(emp.cidade || 'Santo André').trim()];
    const baseLat = h ? h.lat : -23.66, baseLng = h ? h.lng : -46.54;
    const ang = bfcmHash('pa' + idx + (emp.nome || '')) * Math.PI * 2;
    const rad = Math.sqrt(bfcmHash('pr' + idx + (emp.nome || ''))) * 5.5;
    return { lat: baseLat + Math.sin(ang) * rad, lng: baseLng + Math.cos(ang) * rad, phase: bfcmHash('pp' + idx) * 6.28 };
  });
  bfcmMap.built = true;
}

/* ============ REAL OSM / GEOJSON 3D STREETS & BUILDING FOOTPRINTS + SILHOUETTE ENGINE ============ */
function buildBfcmCityScene(empObj) {
  if (!empObj) return null;
  const seed = (empObj.nome || 'Ark') + '|' + (empObj.bairro || '') + '|' + (empObj.m2Min || 65);
  const h0 = bfcmHash(seed + '-fl');
  const m2 = empObj.m2Min || 65;
  const isHouse = /casa|sobrado|terreno|galp/i.test(empObj.nome || '');
  const isHighRise = /tower|grand|wish|park|view|magno|cyrela|patriani|residencial|edificio|edifício|vertical/i.test(empObj.nome || '') || m2 >= 62;
  const floors = isHouse ? 2 : Math.max(5, Math.min(26, isHighRise ? Math.round(10 + h0 * 14) : Math.round(6 + h0 * 7)));
  const heightM = Math.round(floors * 3.15);
  const heroH = isHouse ? 0.58 : (1.15 + (floors / 26) * 2.05);
  const heroW = isHouse ? 1.15 : (0.72 + (bfcmHash(seed + '-w') * 0.28));
  const heroD = isHouse ? 0.95 : (0.64 + (bfcmHash(seed + '-d') * 0.26));
  const hasPodium = floors >= 9;
  const hasCrown = floors >= 11;

  const comps = (DATA?.emps || [])
    .filter(x => x !== empObj && (x.slug === empObj.slug || x.cidade === empObj.cidade))
    .slice(0, 4);

  const blocks = [];
  for (let i = 0; i < 28; i++) {
    const a1 = bfcmHash(`${seed}-b${i}-a`);
    const a2 = bfcmHash(`${seed}-b${i}-b`);
    const a3 = bfcmHash(`${seed}-b${i}-c`);
    const ring = i < 10 ? 1 : (i < 20 ? 2 : 3);
    const angle = (i / (ring === 1 ? 10 : ring === 2 ? 10 : 8)) * Math.PI * 2 + (a1 - 0.5) * 0.42 + ring * 0.5;
    const dist = ring === 1 ? (1.85 + a2 * 0.95) : (ring === 2 ? (3.2 + a2 * 1.4) : (4.8 + a2 * 1.6));
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    const bw = 0.44 + a1 * 0.58;
    const bd = 0.42 + a3 * 0.54;
    const bh = Math.max(0.28, (0.35 + Math.pow(a2, 1.3) * 1.35) * (ring === 3 ? 0.65 : 0.92));
    const isComp = ring === 1 && i < comps.length;
    blocks.push({
      x: bx, z: bz, w: bw, d: bd, h: bh,
      floors: Math.max(2, Math.round(bh * 7)),
      isComp,
      compEmp: isComp ? comps[i] : null,
      litSeed: a3
    });
  }

  return {
    emp: empObj,
    floors,
    heightM,
    heroW, heroD, heroH,
    hasPodium, hasCrown,
    blocks,
    // Upgraded asynchronously with REAL OSM streets & real extruded building polygons!
    osmRoads: null,
    osmPolys: null,
    osmSource: null
  };
}

async function fetchRealOsmSilhouette(empObj, scene) {
  if (!empObj || !scene) return;
  const ll = typeof resolvePropertyLatLng === 'function' ? resolvePropertyLatLng(empObj) : { lat: -23.6639, lng: -46.5383 };
  const key = `${ll.lat.toFixed(4)}:${ll.lng.toFixed(4)}`;
  if (bfcmMap.osmCache[key]) {
    const cached = bfcmMap.osmCache[key];
    scene.osmRoads = cached.roads;
    scene.osmPolys = cached.polys;
    scene.osmSource = cached.source;
    return;
  }

  const scaleM = 25.0; // 1 scene unit = 25 meters
  const cosLat = Math.cos((ll.lat * Math.PI) / 180);
  const toScene = (lat, lon) => [
    ((lon - ll.lng) * 111320 * cosLat) / scaleM,
    -((lat - ll.lat) * 110540) / scaleM
  ];

  // 1. Try connected backend /api/block-3d (uses local edificacoes_3d.geojson + SQLite cache!)
  const apiBase = typeof getArkApiBase === 'function' ? getArkApiBase() : null;
  if (apiBase !== null) {
    try {
      const ctrl = new AbortController();
      const tid = setTimeout(() => ctrl.abort(), 3500);
      const r = await fetch(`${apiBase}/api/block-3d?lat=${ll.lat}&lon=${ll.lng}&radius=200`, { signal: ctrl.signal });
      clearTimeout(tid);
      if (r.ok) {
        const j = await r.json();
        if (j && j.ok && Array.isArray(j.buildings) && j.buildings.length >= 4) {
          const polys = j.buildings
            .filter(b => Array.isArray(b.poly) && b.poly.length >= 3 && (b.dist || 99) > 16)
            .slice(0, 68)
            .map(b => ({
              pts: b.poly.map(pt => [pt[0] / scaleM, -pt[1] / scaleM]),
              cx: (b.cx || 0) / scaleM,
              cz: -(b.cy || 0) / scaleM,
              h: Math.max(0.24, Math.min(2.1, (b.height || 12) / 22.0))
            }));
          const roads = (j.roads || [])
            .filter(rd => Array.isArray(rd.pts) && rd.pts.length >= 2)
            .slice(0, 36)
            .map(rd => ({
              isAve: /primary|secondary|tertiary|trunk/i.test(rd.kind || ''),
              pts: rd.pts.map(pt => [pt[0] / scaleM, -pt[1] / scaleM])
            }));
          if (polys.length >= 4 || roads.length >= 2) {
            const packed = { polys, roads, source: j.source === 'local_geojson' ? 'GEOJSON REAL' : 'OSM REAL' };
            bfcmMap.osmCache[key] = packed;
            scene.osmPolys = polys;
            scene.osmRoads = roads;
            scene.osmSource = packed.source;
            return;
          }
        }
      }
    } catch (_) {}
  }

  // 2. Direct CORS-enabled OpenStreetMap Overpass query (works 100% live on GitHub Pages for ANY Brazilian city!)
  try {
    const q = `[out:json][timeout:6];(way["building"](around:185,${ll.lat.toFixed(5)},${ll.lng.toFixed(5)});way["highway"~"primary|secondary|tertiary|residential|living_street"](around:210,${ll.lat.toFixed(5)},${ll.lng.toFixed(5)}););out geom qt 110;`;
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 5000);
    const resp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(q),
      signal: ctrl.signal
    });
    clearTimeout(tid);
    if (!resp.ok) return;
    const data = await resp.json();
    const polys = [];
    const roads = [];
    for (const el of (data.elements || [])) {
      if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 2) continue;
      const tags = el.tags || {};
      if (tags.building && el.geometry.length >= 4) {
        const pts = el.geometry.slice(0, -1).map(g => toScene(g.lat, g.lon));
        if (pts.length < 3 || pts.length > 16) continue;
        let sx = 0, sz = 0;
        for (const p of pts) { sx += p[0]; sz += p[1]; }
        const cx = sx / pts.length, cz = sz / pts.length;
        const dist = Math.hypot(cx, cz);
        if (dist < 0.72 || dist > 7.6) continue; // Keep center clear for hero building silhouette
        const lvls = Number(tags['building:levels']) || 0;
        const hMeters = Number(String(tags.height || '').replace(/[^0-9.]/g, '')) || (lvls ? lvls * 3.1 : 8 + bfcmHash('osm-' + el.id) * 16);
        polys.push({ pts, cx, cz, h: Math.max(0.24, Math.min(2.05, hMeters / 22.0)) });
      } else if (tags.highway) {
        const pts = el.geometry.slice(0, 24).map(g => toScene(g.lat, g.lon));
        roads.push({
          isAve: /primary|secondary|tertiary|trunk/i.test(tags.highway),
          pts
        });
      }
    }
    if (polys.length >= 4 || roads.length >= 2) {
      const packed = { polys: polys.slice(0, 64), roads: roads.slice(0, 38), source: 'OSM REAL' };
      bfcmMap.osmCache[key] = packed;
      scene.osmPolys = packed.polys;
      scene.osmRoads = packed.roads;
      scene.osmSource = packed.source;
    }
  } catch (_) {}
}

function drawBfcmExtrudedPolygon(ctx, projFn, pts2d, baseY, h, opts) {
  const n = pts2d.length;
  if (n < 3) return null;
  const bot = [], top = [];
  for (let i = 0; i < n; i++) {
    const pb = projFn(pts2d[i][0], baseY, pts2d[i][1]);
    const pt = projFn(pts2d[i][0], baseY + h, pts2d[i][1]);
    if (!pb || !pt) return null;
    bot.push(pb);
    top.push(pt);
  }
  // Walls sorted back-to-front
  const walls = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    walls.push({
      i, j,
      depth: (bot[i].z + bot[j].z + top[i].z + top[j].z) * 0.25,
      shade: (i % 2 === 0) ? opts.sideA : opts.sideB
    });
  }
  walls.sort((a, b) => b.depth - a.depth);
  for (const w of walls) {
    ctx.beginPath();
    ctx.moveTo(bot[w.i].x, bot[w.i].y);
    ctx.lineTo(bot[w.j].x, bot[w.j].y);
    ctx.lineTo(top[w.j].x, top[w.j].y);
    ctx.lineTo(top[w.i].x, top[w.i].y);
    ctx.closePath();
    ctx.fillStyle = w.shade;
    ctx.fill();
  }
  // Roof polygon
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    if (i === 0) ctx.moveTo(top[i].x, top[i].y); else ctx.lineTo(top[i].x, top[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = opts.roof;
  ctx.fill();
  // Crisp silhouette edges (roof + vertical corners)
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    ctx.moveTo(top[i].x, top[i].y); ctx.lineTo(top[j].x, top[j].y);
    ctx.moveTo(bot[i].x, bot[i].y); ctx.lineTo(top[i].x, top[i].y);
  }
  ctx.strokeStyle = opts.edgeStroke;
  ctx.lineWidth = opts.edgeLw || 0.72;
  ctx.stroke();
  return top[0];
}

function drawBfcm3DPrism(ctx, projFn, cx, baseY, cz, w, d, h, opts) {
  const hw = w * 0.5, hd = d * 0.5;
  const topY = baseY + h;
  const corners = [
    [cx - hw, baseY, cz - hd], [cx + hw, baseY, cz - hd],
    [cx + hw, baseY, cz + hd], [cx - hw, baseY, cz + hd],
    [cx - hw, topY,  cz - hd], [cx + hw, topY,  cz - hd],
    [cx + hw, topY,  cz + hd], [cx - hw, topY,  cz + hd]
  ];
  const pts = corners.map(c => projFn(c[0], c[1], c[2]));
  if (pts.some(p => !p)) return null;

  const faces = [
    { idx: [0, 1, 5, 4], shade: opts.sideA },
    { idx: [1, 2, 6, 5], shade: opts.sideB },
    { idx: [2, 3, 7, 6], shade: opts.sideA },
    { idx: [3, 0, 4, 7], shade: opts.sideB },
    { idx: [4, 5, 6, 7], shade: opts.roof }
  ];
  faces.forEach(f => {
    f.depth = (pts[f.idx[0]].z + pts[f.idx[1]].z + pts[f.idx[2]].z + pts[f.idx[3]].z) * 0.25;
  });
  faces.sort((a, b) => b.depth - a.depth);

  for (const f of faces) {
    const [i0, i1, i2, i3] = f.idx;
    ctx.beginPath();
    ctx.moveTo(pts[i0].x, pts[i0].y);
    ctx.lineTo(pts[i1].x, pts[i1].y);
    ctx.lineTo(pts[i2].x, pts[i2].y);
    ctx.lineTo(pts[i3].x, pts[i3].y);
    ctx.closePath();
    ctx.fillStyle = f.shade;
    ctx.fill();
  }

  if (opts.floorLines && opts.floorLines > 1) {
    ctx.strokeStyle = opts.floorStroke;
    ctx.lineWidth = opts.floorLw || 0.75;
    const step = Math.max(1, Math.floor(opts.floorLines / 14));
    for (let fl = step; fl < opts.floorLines; fl += step) {
      const fy = baseY + (h * fl) / opts.floorLines;
      const p0 = projFn(cx - hw, fy, cz - hd);
      const p1 = projFn(cx + hw, fy, cz - hd);
      const p2 = projFn(cx + hw, fy, cz + hd);
      const p3 = projFn(cx - hw, fy, cz + hd);
      if (!p0 || !p1 || !p2 || !p3) continue;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
  ctx.beginPath();
  for (const [a, b] of edges) {
    ctx.moveTo(pts[a].x, pts[a].y);
    ctx.lineTo(pts[b].x, pts[b].y);
  }
  ctx.strokeStyle = opts.edgeStroke;
  ctx.lineWidth = opts.edgeLw || 1;
  ctx.stroke();

  return projFn(cx, topY, cz);
}

let _bfcmBloomWhite = null;
let _bfcmBloomWarm = null;
function getBfcmBloomSprites() {
  if (_bfcmBloomWhite && _bfcmBloomWarm) return { white: _bfcmBloomWhite, warm: _bfcmBloomWarm };
  const make = (r0, g0, b0) => {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, `rgba(${r0},${g0},${b0},1)`);
    gr.addColorStop(0.18, `rgba(${r0},${g0},${b0},0.55)`);
    gr.addColorStop(0.45, `rgba(${r0},${g0},${b0},0.16)`);
    gr.addColorStop(1, `rgba(${r0},${g0},${b0},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    return c;
  };
  _bfcmBloomWhite = make(235, 244, 255);
  _bfcmBloomWarm = make(255, 224, 180);
  return { white: _bfcmBloomWhite, warm: _bfcmBloomWarm };
}

function renderBfcmCitySilhouette(ctx, W, H, tSec, cityAlpha, riseT, isDesk) {
  const sc = bfcmMap.cityScene;
  if (!sc || cityAlpha <= 0.005) return;

  const anchorX = isDesk ? W * 0.71 : W * 0.62;
  const anchorY = isDesk ? H * 0.58 : 202;
  const zoomScale = 0.58 + 0.42 * bfcmSmoothstep(0.0, 1.0, cityAlpha);
  const dist = (isDesk ? 7.6 : 10.2) / zoomScale;
  const yaw = bfcmMap.cityYaw;
  const pitch = bfcmMap.cityPitch;
  const ex = Math.cos(yaw) * Math.cos(pitch) * dist;
  const ey = Math.sin(pitch) * dist + 0.85;
  const ez = Math.sin(yaw) * Math.cos(pitch) * dist;
  const fovScale = Math.min(W, H) * (isDesk ? 1.08 : 1.12);
  const cam = bfcmMakeCam(ex, ey, ez, 0, sc.heroH * 0.34, 0, fovScale, anchorX, anchorY);
  const proj = (wx, wy, wz) => bfcmProject(cam, wx, wy, wz);

  ctx.save();
  ctx.globalAlpha = cityAlpha;

  // 1. Subtle radial ambient pool on the dark city floor
  const floorCenter = proj(0, 0, 0);
  if (floorCenter) {
    const poolR = isDesk ? 340 : 210;
    const pool = ctx.createRadialGradient(floorCenter.x, floorCenter.y, 0, floorCenter.x, floorCenter.y, poolR);
    pool.addColorStop(0, 'rgba(82, 178, 255, 0.14)');
    pool.addColorStop(0.35, 'rgba(180, 205, 240, 0.055)');
    pool.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(floorCenter.x, floorCenter.y, poolR, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Real OSM Street Polylines (when loaded) OR sleek Vercel flowShield perspective grid
  if (sc.osmRoads && sc.osmRoads.length >= 2) {
    for (const rd of sc.osmRoads) {
      ctx.beginPath();
      let pen = false;
      for (const pt of rd.pts) {
        const p = proj(pt[0], 0.005, pt[1]);
        if (!p) { pen = false; continue; }
        if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = rd.isAve ? 'rgba(220, 232, 248, 0.22)' : 'rgba(185, 200, 224, 0.10)';
      ctx.lineWidth = rd.isAve ? 1.45 : 0.85;
      ctx.stroke();
    }
  } else {
    const gridN = 8, gridStep = 0.82;
    for (let i = -gridN; i <= gridN; i++) {
      const fade = Math.max(0.08, 1 - Math.abs(i) / (gridN + 0.6));
      const isAve = (i === -1 || i === 1 || i === 0);
      const alpha = (isAve ? 0.14 : 0.055) * fade;
      const pA = proj(i * gridStep, 0, -gridN * gridStep), pB = proj(i * gridStep, 0, gridN * gridStep);
      if (pA && pB) {
        ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y);
        ctx.strokeStyle = `rgba(210, 224, 245, ${alpha.toFixed(3)})`;
        ctx.lineWidth = isAve ? 1.05 : 0.7; ctx.stroke();
      }
      const pC = proj(-gridN * gridStep, 0, i * gridStep), pD = proj(gridN * gridStep, 0, i * gridStep);
      if (pC && pD) {
        ctx.beginPath(); ctx.moveTo(pC.x, pC.y); ctx.lineTo(pD.x, pD.y);
        ctx.strokeStyle = `rgba(210, 224, 245, ${alpha.toFixed(3)})`;
        ctx.lineWidth = isAve ? 1.05 : 0.7; ctx.stroke();
      }
    }
  }

  // 3. Expanding emerald/white concentric ripples around target lot
  if (floorCenter) {
    const pulse = (tSec * 0.55) % 1;
    for (let r = 0; r < 2; r++) {
      const rp = (pulse + r * 0.5) % 1;
      const rad = 0.8 + rp * 3.8;
      ctx.beginPath();
      for (let s = 0; s <= 36; s++) {
        const ang = (s / 36) * Math.PI * 2;
        const p = proj(Math.cos(ang) * rad, 0.01, Math.sin(ang) * rad);
        if (!p) continue;
        if (s === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = r === 0
        ? `rgba(82, 178, 255, ${((1 - rp) * 0.42).toFixed(3)})`
        : `rgba(255, 255, 255, ${((1 - rp) * 0.20).toFixed(3)})`;
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }
  }

  // 4. Depth-sort REAL OSM building polygons (or procedural blocks) + hero building silhouette!
  const useOsm = Array.isArray(sc.osmPolys) && sc.osmPolys.length >= 4;
  const drawList = useOsm
    ? sc.osmPolys.map(b => {
        const cp = proj(b.cx, b.h * 0.5, b.cz);
        return { kind: 'osm', b, depth: cp ? cp.z : 999 };
      })
    : sc.blocks.map(b => {
        const cp = proj(b.x, b.h * 0.5, b.z);
        return { kind: 'block', b, depth: cp ? cp.z : 999 };
      });

  const heroCenter = proj(0, sc.heroH * 0.5, 0);
  drawList.push({ kind: 'hero', depth: heroCenter ? heroCenter.z : 10 });
  drawList.sort((a, b) => b.depth - a.depth);

  let heroCrownPt = null;
  const heroEase = 1 - Math.pow(1 - Math.max(0, Math.min(1, riseT)), 3);

  for (const item of drawList) {
    if (item.kind === 'osm') {
      const b = item.b;
      const distFromHero = Math.hypot(b.cx, b.cz);
      const nearFade = Math.max(0.16, 1 - distFromHero / 7.8);
      const curH = b.h * Math.min(1, Math.max(0.12, heroEase * 1.15 - distFromHero * 0.04));
      drawBfcmExtrudedPolygon(ctx, proj, b.pts, 0, curH, {
        sideA: `rgba(11, 13, 18, ${(0.80 * nearFade).toFixed(3)})`,
        sideB: `rgba(6, 8, 11, ${(0.86 * nearFade).toFixed(3)})`,
        roof: `rgba(18, 22, 30, ${(0.82 * nearFade).toFixed(3)})`,
        edgeStroke: `rgba(195, 210, 232, ${(0.24 * nearFade).toFixed(3)})`,
        edgeLw: 0.78
      });
    } else if (item.kind === 'block') {
      const b = item.b;
      const distFromHero = Math.hypot(b.x, b.z);
      const nearFade = Math.max(0.18, 1 - distFromHero / 7.2);
      const bRise = Math.min(1, Math.max(0.08, heroEase * 1.15 - distFromHero * 0.05));
      const curH = b.h * bRise;
      const topPt = drawBfcm3DPrism(ctx, proj, b.x, 0, b.z, b.w, b.d, curH, {
        sideA: `rgba(10, 12, 16, ${(0.78 * nearFade).toFixed(3)})`,
        sideB: `rgba(6, 7, 10, ${(0.84 * nearFade).toFixed(3)})`,
        roof: `rgba(16, 19, 25, ${(0.80 * nearFade).toFixed(3)})`,
        edgeStroke: b.isComp
          ? `rgba(220, 232, 248, ${(0.36 * nearFade).toFixed(3)})`
          : `rgba(180, 194, 215, ${(0.17 * nearFade).toFixed(3)})`,
        edgeLw: b.isComp ? 0.95 : 0.72
      });
      if (b.isComp && topPt && heroEase > 0.7) {
        ctx.beginPath();
        ctx.arc(topPt.x, topPt.y, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.fill();
      }
    } else {
      // 5. HERO TARGET BUILDING 3D ARCHITECTURAL SILHOUETTE
      const curH = Math.max(0.08, sc.heroH * heroEase);
      const fw = sc.heroW * 0.66, fd = sc.heroD * 0.66;
      const fp = [proj(-fw, 0.015, -fd), proj(fw, 0.015, -fd), proj(fw, 0.015, fd), proj(-fw, 0.015, fd)];
      if (fp.every(Boolean)) {
        ctx.beginPath();
        ctx.moveTo(fp[0].x, fp[0].y); ctx.lineTo(fp[1].x, fp[1].y);
        ctx.lineTo(fp[2].x, fp[2].y); ctx.lineTo(fp[3].x, fp[3].y);
        ctx.closePath();
        ctx.fillStyle = 'rgba(82, 178, 255, 0.12)'; ctx.fill();
        ctx.strokeStyle = 'rgba(82, 178, 255, 0.75)'; ctx.lineWidth = 1.3; ctx.stroke();
      }

      let shaftBase = 0;
      if (sc.hasPodium) {
        const podH = Math.min(curH * 0.18, 0.34);
        drawBfcm3DPrism(ctx, proj, 0, 0, 0, sc.heroW * 1.24, sc.heroD * 1.24, podH, {
          sideA: 'rgba(18, 22, 30, 0.90)',
          sideB: 'rgba(11, 13, 19, 0.92)',
          roof: 'rgba(28, 34, 46, 0.90)',
          edgeStroke: 'rgba(255, 255, 255, 0.58)',
          edgeLw: 1.05
        });
        shaftBase = podH * 0.92;
      }

      const mainH = Math.max(0.05, curH - shaftBase);
      heroCrownPt = drawBfcm3DPrism(ctx, proj, 0, shaftBase, 0, sc.heroW, sc.heroD, mainH, {
        sideA: 'rgba(20, 25, 34, 0.88)',
        sideB: 'rgba(12, 15, 22, 0.92)',
        roof: 'rgba(34, 42, 56, 0.90)',
        edgeStroke: 'rgba(255, 255, 255, 0.92)',
        edgeLw: 1.35,
        floorLines: sc.floors,
        floorStroke: 'rgba(255, 255, 255, 0.19)',
        floorLw: 0.7
      });

      if (sc.hasCrown && heroEase > 0.55) {
        const crownH = 0.24 * heroEase;
        const cTop = drawBfcm3DPrism(ctx, proj, 0, shaftBase + mainH, 0, sc.heroW * 0.64, sc.heroD * 0.64, crownH, {
          sideA: 'rgba(26, 32, 44, 0.90)',
          sideB: 'rgba(16, 20, 28, 0.92)',
          roof: 'rgba(48, 58, 76, 0.92)',
          edgeStroke: 'rgba(255, 255, 255, 0.95)',
          edgeLw: 1.2
        });
        if (cTop) heroCrownPt = cTop;
      }

      if (heroCrownPt && heroEase > 0.6) {
        const spireTop = proj(0, curH + (sc.hasCrown ? 0.52 : 0.34), 0);
        if (spireTop) {
          const gLaser = ctx.createLinearGradient(heroCrownPt.x, heroCrownPt.y, spireTop.x, spireTop.y);
          gLaser.addColorStop(0, 'rgba(82, 178, 255, 0.95)');
          gLaser.addColorStop(1, 'rgba(255, 255, 255, 0.20)');
          ctx.beginPath(); ctx.moveTo(heroCrownPt.x, heroCrownPt.y); ctx.lineTo(spireTop.x, spireTop.y);
          ctx.strokeStyle = gLaser; ctx.lineWidth = 1.4; ctx.stroke();

          ctx.beginPath(); ctx.arc(heroCrownPt.x, heroCrownPt.y, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#52B2FF'; ctx.fill();
          ctx.beginPath(); ctx.arc(heroCrownPt.x, heroCrownPt.y, 1.8, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
          heroCrownPt = spireTop;
        }
      }
    }
  }

  // 6. Silky Vercel fiber threads + Floating Architectural Callout Card
  if (heroCrownPt && heroEase > 0.5) {
    const fiberA = Math.min(1, (heroEase - 0.5) / 0.5);
    for (let f = 0; f < 3; f++) {
      const sx = heroCrownPt.x + (f - 1) * (isDesk ? 115 : 62);
      const sy = -10;
      const cp1x = sx + (f - 1) * -28, cp1y = heroCrownPt.y * 0.42;
      const cp2x = heroCrownPt.x + (f - 1) * 18, cp2y = heroCrownPt.y - 36;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, heroCrownPt.x, heroCrownPt.y);
      ctx.strokeStyle = `rgba(220, 232, 255, ${(0.16 * fiberA).toFixed(3)})`;
      ctx.lineWidth = 0.9; ctx.stroke();

      const pt = (tSec * (0.34 + f * 0.08) + f * 0.37) % 1;
      const mt = 1 - pt;
      const px = mt*mt*mt*sx + 3*mt*mt*pt*cp1x + 3*mt*pt*pt*cp2x + pt*pt*pt*heroCrownPt.x;
      const py = mt*mt*mt*sy + 3*mt*mt*pt*cp1y + 3*mt*pt*pt*cp2y + pt*pt*pt*heroCrownPt.y;
      ctx.beginPath(); ctx.arc(px, py, 2.0, 0, Math.PI * 2);
      ctx.fillStyle = f === 1 ? '#52B2FF' : '#FFFFFF'; ctx.fill();
    }

    const emp = sc.emp;
    const osmBadge = sc.osmSource ? ` · ${sc.osmSource}` : '';
    const cityTxt = isDesk
      ? `${(emp.cidade || 'Santo André').toUpperCase()} · ${(emp.bairro || '').toUpperCase()}`
      : (emp.bairro || emp.cidade || 'Santo André').toUpperCase();
    const specTxt = isDesk
      ? `${sc.floors} PAV · ~${sc.heightM}M${osmBadge}`
      : `${sc.floors} PAV · ~${sc.heightM}M`;
    const priceTxt = `${fmtBRL(emp.pm2)}/m² · ${emp.m2Min || 60} m²`;

    ctx.save();
    ctx.font = '600 10px "Geist Mono", monospace';
    const w1 = ctx.measureText(cityTxt).width + 36;
    ctx.font = '400 9.5px "Geist Mono", monospace';
    const w2 = ctx.measureText(specTxt).width + 28;
    const boxW = isDesk ? Math.max(220, Math.min(340, Math.ceil(Math.max(w1, w2)))) : Math.max(152, Math.min(186, Math.ceil(Math.max(w1, w2))));
    const boxH = isDesk ? 58 : 52;
    let bx = isDesk ? (heroCrownPt.x + 22) : 12;
    if (isDesk && bx + boxW > W - 14) bx = heroCrownPt.x - boxW - 22;
    bx = Math.max(12, Math.min(W - boxW - 12, bx));
    const by = isDesk ? Math.max(74, heroCrownPt.y - boxH * 0.5) : 114;

    ctx.globalAlpha = cityAlpha * fiberA;
    ctx.beginPath();
    ctx.moveTo(heroCrownPt.x, heroCrownPt.y);
    ctx.lineTo(bx > heroCrownPt.x ? bx : bx + boxW, by + boxH * 0.5);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)'; ctx.lineWidth = 1; ctx.stroke();

    ctx.fillStyle = 'rgba(4, 5, 8, 0.92)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(bx, by, boxW, boxH, 10); ctx.fill(); ctx.stroke();

    ctx.beginPath(); ctx.arc(bx + 13, by + 16, 3, 0, Math.PI * 2); ctx.fillStyle = '#52B2FF'; ctx.fill();
    ctx.font = '600 10px "Geist Mono", monospace'; ctx.fillStyle = '#FFFFFF'; ctx.fillText(cityTxt, bx + 22, by + 19);
    ctx.font = '400 9.5px "Geist Mono", monospace'; ctx.fillStyle = 'rgba(255, 255, 255, 0.56)'; ctx.fillText(specTxt, bx + 13, by + 35);
    ctx.font = '500 10px "Geist Mono", monospace'; ctx.fillStyle = '#52B2FF'; ctx.fillText(priceTxt, bx + 13, by + 49);
    ctx.restore();
  }

  ctx.restore();
}

function renderBfcmMapFrame(ts) {
  if (!bfcmMap.running) return;
  const canvas = document.getElementById('ark-bfcm-map');
  if (!canvas) { bfcmMap.running = false; return; }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = window.innerWidth;
  const H = window.innerHeight;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  bfcmMap.W = W;
  bfcmMap.H = H;
  bfcmMap.dpr = dpr;

  const rawDt = (ts - (bfcmMap.lastTs || ts)) * 0.001;
  const dt = rawDt > 0 ? Math.min(0.033, rawDt) : 0.016;
  bfcmMap.lastTs = ts;
  const tSec = ts * 0.001;
  const isDesk = W >= 1024;

  let u = 0;
  if (bfcmMap.zoomMode === 'in') {
    const raw = Math.min(1, Math.max(0, (ts - bfcmMap.zoomStartTs) / bfcmMap.zoomDurMs));
    u = 1 - Math.pow(1 - raw, 4);

    if (raw >= 0.44 && !bfcmMap.stageMounted && bfcmMap.zoomEmp) {
      bfcmMap.stageMounted = true;
      openStaylineStage(bfcmMap.zoomEmp, { layout: 'details', keepGlobeLive: true });
      const stView = document.getElementById('analysis-stage-view');
      if (stView) stView.classList.remove('hidden');
      revealStageEntrance();
    }
    if (raw >= 1) {
      bfcmMap.zoomMode = 'locked';
      const layer = document.getElementById('ark-bfcm-map-layer');
      if (layer) { layer.classList.remove('is-zooming'); layer.classList.add('is-stage-globe'); }
      const homeView = document.getElementById('url-home-view');
      if (homeView) { homeView.classList.add('hidden'); homeView.classList.remove('bfcm-exiting'); }
      document.getElementById('bfcm-zoom-hud')?.classList.add('hidden');
    }
  } else if (bfcmMap.zoomMode === 'locked') {
    u = 1;
    if (!bfcmMap.dragging) {
      bfcmMap.cityYaw += (0.085 + bfcmMap.cityVelYaw) * dt;
      bfcmMap.cityVelYaw *= 0.92;
    }
  } else if (bfcmMap.zoomMode === 'out') {
    const raw = Math.min(1, Math.max(0, (ts - bfcmMap.zoomStartTs) / 760));
    u = Math.pow(1 - raw, 3);
    bfcmMap.panLng *= 0.88;
    if (raw >= 1) {
      bfcmMap.zoomMode = 'idle';
      const layer = document.getElementById('ark-bfcm-map-layer');
      if (layer) layer.classList.remove('is-zooming', 'is-stage-globe');
    }
  } else {
    if (!bfcmMap.dragging) {
      bfcmMap.panLng += bfcmMap.velLng * dt;
      bfcmMap.velLng *= 0.88;
      bfcmMap.panLng *= 0.96;
    }
  }

  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = '#0A0B0D';
  ctx.fillRect(0, 0, W, H);

  // Deep-space starfield (static, gob.uixninja-style)
  if (!bfcmMap.stars) {
    bfcmMap.stars = [];
    for (let i = 0; i < 140; i++) bfcmMap.stars.push({ x: bfcmHash('sx' + i), y: bfcmHash('sy' + i), r: 0.4 + bfcmHash('sr' + i) * 1.0, a: 0.15 + bfcmHash('sa' + i) * 0.5 });
  }
  for (const s of bfcmMap.stars) {
    ctx.fillStyle = `rgba(214, 228, 255, ${s.a.toFixed(2)})`;
    ctx.fillRect(s.x * W, s.y * H, s.r, s.r);
  }

  const worldAlpha = 1 - bfcmSmoothstep(0.46, 0.78, u);
  const cityAlpha = bfcmSmoothstep(0.36, 0.76, u);

  // LAYER A: 3D ORTHOGRAPHIC GLOBE (dark navy body + sapphire rim glow) — dots are the properties Ark analysed
  if (worldAlpha > 0.005) {
    const cardsEl = document.getElementById('ark-home-cards-wrap');
    let cardsBottom = isDesk ? H * 0.48 : H * 0.50;
    if (cardsEl && bfcmMap.zoomMode === 'idle') {
      const r = cardsEl.getBoundingClientRect();
      if (r && r.bottom > 180 && r.bottom < H - 140) cardsBottom = r.bottom;
    }
    const availTop = cardsBottom + (isDesk ? 18 : 26);
    const availBot = H - (isDesk ? 10 : 14);
    const availH = Math.max(220, availBot - availTop);
    const R = isDesk ? Math.min(W * 0.36, availH * 0.68) : Math.min(W * 0.90, availH * 0.80);
    const baseCx = W * 0.5;
    const baseCy = availTop + R * 0.90;

    // Slow ambient drift + user pan
    const cLng = -47 + bfcmMap.panLng * 1.6 + Math.sin(tSec * 0.12) * 5;
    const phi0 = -20 * Math.PI / 180, sp0 = Math.sin(phi0), cp0 = Math.cos(phi0);
    const D = Math.PI / 180;

    const proj = (lngDeg, latDeg) => {
      const lam = (lngDeg - cLng) * D, phi = latDeg * D;
      const cl = Math.cos(lam), cph = Math.cos(phi), sph = Math.sin(phi);
      const cosc = sp0 * sph + cp0 * cph * cl;
      return { x: baseCx + R * cph * Math.sin(lam), y: baseCy - R * (cp0 * sph - sp0 * cph * cl), k: cosc };
    };

    const diveT = bfcmSmoothstep(0.0, 0.78, u);
    const zoomScale = 1.0 + Math.pow(diveT, 2.0) * (isDesk ? 13.5 : 10.5);
    const tgt = proj(bfcmMap.targetLngDeg, bfcmMap.targetLatDeg);
    const destX = isDesk ? W * 0.71 : W * 0.62;
    const destY = isDesk ? H * 0.58 : 202;
    const dive = (bx, by) => diveT <= 0.0001 ? { x: bx, y: by } : {
      x: (tgt.x + (destX - tgt.x) * diveT) + (bx - tgt.x) * zoomScale,
      y: (tgt.y + (destY - tgt.y) * diveT) + (by - tgt.y) * zoomScale
    };
    const toScreen = (lngDeg, latDeg) => {
      const q = proj(lngDeg, latDeg);
      const s = dive(q.x, q.y);
      s.v = q.k > 0.03; s.k = q.k;
      return s;
    };

    ctx.save();
    ctx.globalAlpha = worldAlpha;

    // 0. Globe body + atmosphere rim
    const gc = dive(baseCx, baseCy), gR = R * zoomScale;
    const halo = ctx.createRadialGradient(gc.x, gc.y, gR * 0.96, gc.x, gc.y, gR * 1.16);
    halo.addColorStop(0, 'rgba(60, 147, 255, 0.55)');
    halo.addColorStop(0.18, 'rgba(60, 147, 255, 0.20)');
    halo.addColorStop(1, 'rgba(60, 147, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(gc.x, gc.y, gR * 1.16, 0, Math.PI * 2); ctx.fill();

    const body = ctx.createRadialGradient(gc.x - gR * 0.18, gc.y - gR * 0.30, gR * 0.1, gc.x, gc.y, gR);
    body.addColorStop(0, '#1b212d');
    body.addColorStop(0.62, '#141922');
    body.addColorStop(1, '#0c0f15');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(gc.x, gc.y, gR, 0, Math.PI * 2); ctx.fill();

    // bright limb line (strongest on top, like the reference)
    const limb = ctx.createLinearGradient(gc.x, gc.y - gR, gc.x, gc.y + gR * 0.2);
    limb.addColorStop(0, 'rgba(150, 205, 255, 0.95)');
    limb.addColorStop(0.25, 'rgba(82, 178, 255, 0.35)');
    limb.addColorStop(1, 'rgba(82, 178, 255, 0.05)');
    ctx.strokeStyle = limb; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(gc.x, gc.y, gR, 0, Math.PI * 2); ctx.stroke();

    // 1. Natural Earth continent dots (slate-blue, fade toward the limb)
    const nLand = bfcmMap.landCount;
    const landSz = Math.min(2.8, (isDesk ? 1.5 : 1.2) * (1 + diveT * 0.6));
    for (let i = 0; i < nLand; i++) {
      const p = toScreen(bfcmMap.landLng[i], bfcmMap.landLat[i]);
      if (!p.v || p.x < -4 || p.x > W + 4 || p.y < -4 || p.y > H + 4) continue;
      const a = 0.14 + 0.44 * Math.pow(p.k, 0.6);
      ctx.fillStyle = `rgba(122, 150, 196, ${a.toFixed(3)})`;
      ctx.fillRect(p.x - landSz * 0.5, p.y - landSz * 0.5, landSz, landSz);
    }

    // 2. Additive sapphire city lights + blue blooms
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let c = 0; c < bfcmMap.chromBlooms.length; c++) {
      const cb = bfcmMap.chromBlooms[c];
      const p = toScreen(cb.lng, cb.lat);
      if (!p.v) continue;
      const rad = cb.r * (isDesk ? 0.9 : 0.55) * (1 + diveT * 0.6);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
      g.addColorStop(0, `rgba(82, 178, 255, ${(cb.blue * 0.55 * p.k).toFixed(3)})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < bfcmMap.cityLights.length; i++) {
      const cl = bfcmMap.cityLights[i];
      const p = toScreen(cl.lng, cl.lat);
      if (!p.v || p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) continue;
      const twinkle = 0.84 + 0.16 * Math.sin(tSec * 2.1 + cl.phase);
      const br = cl.intensity * twinkle * Math.pow(p.k, 0.5);
      if (br < 0.06) continue;
      const dotR = (cl.isCore ? (1.5 + br * 0.8) : (0.95 + br * 0.6)) * (isDesk ? 1 : 0.8);
      ctx.fillStyle = `rgba(116, 206, 255, ${Math.min(0.95, br * 0.80).toFixed(3)})`;
      ctx.fillRect(p.x - dotR * 0.5, p.y - dotR * 0.5, dotR, dotR);
    }

    // 3. Every property analysed by Ark = one glowing point (clustered by city hub)
    const pd = bfcmMap.propDots || [];
    for (let i = 0; i < pd.length; i++) {
      const d = pd[i];
      const p = toScreen(d.lng, d.lat);
      if (!p.v) continue;
      const tw = 0.7 + 0.3 * Math.sin(tSec * 1.6 + d.phase);
      const rad = (isDesk ? 3.6 : 3) * (1 + diveT * 0.5) * (0.8 + 0.4 * tw);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
      g.addColorStop(0, `rgba(190, 228, 255, ${(0.95 * tw * p.k).toFixed(3)})`);
      g.addColorStop(0.35, `rgba(82, 178, 255, ${(0.45 * tw * p.k).toFixed(3)})`);
      g.addColorStop(1, 'rgba(60, 147, 255, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 4. Interactive city hubs (hover preview + click to filter Home cards)
    for (let i = 0; i < bfcmMap.cityHubs.length; i++) {
      const hub = bfcmMap.cityHubs[i];
      const p = toScreen(hub.lng, hub.lat);
      if (!p.v || p.x < 0 || p.x > W || p.y < 0 || p.y > H) { hub._sx = -999; hub._sy = -999; continue; }
      hub._sx = p.x; hub._sy = p.y;
      const isHov = bfcmMap.hoveredHub === hub || (typeof arkHomeCityFilter === 'string' && arkHomeCityFilter === hub.cidade);
      const pulse = (tSec * 0.72 + hub.phase) % 1;
      if (isHov || i === 0) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5 + pulse * (isHov ? 22 : 15), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(116, 206, 255, ${((1 - pulse) * (isHov ? 0.90 : 0.45)).toFixed(3)})`;
        ctx.lineWidth = isHov ? 1.5 : 1;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, isHov ? 4.2 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = isHov ? '#74CEFF' : 'rgba(116, 206, 255, 0.85)';
      ctx.fill();
    }

    // 5. Featured property beacons (light up when hovering cards above)
    for (let i = 0; i < bfcmMap.beacons.length; i++) {
      const b = bfcmMap.beacons[i];
      const p = toScreen(b.lng, b.lat);
      if (!p.v || p.x < 0 || p.x > W || p.y < 0 || p.y > H) { b._sx = -999; b._sy = -999; continue; }
      b._sx = p.x; b._sy = p.y;
      const isHov = bfcmMap.hoveredBeacon === b || bfcmMap.highlightedEmpIdx === b.empIdx;
      if (isHov) {
        const pulse = (tSec * 1.1 + b.phase) % 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, 4 + pulse * 22, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(116, 206, 255, ${((1 - pulse) * 0.92).toFixed(3)})`;
        ctx.lineWidth = 1.5; ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#74CEFF'; ctx.fill();
      }
    }

    // Target lock pulse during zoom
    if (bfcmMap.zoomMode === 'in' && bfcmMap.zoomEmp) {
      const tp = toScreen(bfcmMap.targetLngDeg, bfcmMap.targetLatDeg);
      ctx.beginPath(); ctx.arc(tp.x, tp.y, 10 + diveT * 46, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(116, 206, 255, ${(0.72 * (1 - diveT * 0.5)).toFixed(3)})`;
      ctx.lineWidth = 1.4; ctx.stroke();

      const zhStatus = document.getElementById('bfcm-zh-status');
      const zhCoords = document.getElementById('bfcm-zh-coords');
      if (zhStatus) {
        zhStatus.textContent = u < 0.38
          ? 'ORBITANDO BRASIL'
          : (u < 0.72 ? `APROXIMANDO ${(bfcmMap.zoomEmp.cidade || 'CIDADE').toUpperCase()}` : 'SILHUETA 3D DO IMÓVEL');
      }
      if (zhCoords) {
        const flTxt = bfcmMap.cityScene ? ` · ${bfcmMap.cityScene.floors} PAV` : '';
        zhCoords.textContent = `${Math.abs(bfcmMap.targetLatDeg).toFixed(3)}° S, ${Math.abs(bfcmMap.targetLngDeg).toFixed(3)}° W${flTxt}`;
      }
    }
    ctx.restore();
  }

  // LAYER B: ZOOMED CITY STREETS + REAL OSM FOOTPRINTS & 3D ARCHITECTURAL BUILDING SILHOUETTE
  if (cityAlpha > 0.005 && bfcmMap.cityScene) {
    const riseT = bfcmMap.zoomMode === 'locked' ? 1 : bfcmSmoothstep(0.52, 0.98, u);
    renderBfcmCitySilhouette(ctx, W, H, tSec, cityAlpha, riseT, isDesk);
  }

  bfcmMap.raf = requestAnimationFrame(renderBfcmMapFrame);
}

function startBfcmMapEngine() {
  if (!bfcmMap.built) buildBfcmMapData();
  const layer = document.getElementById('ark-bfcm-map-layer');
  if (layer) layer.classList.remove('is-hidden-stage');
  if (!bfcmMap.running) {
    bfcmMap.running = true;
    bfcmMap.lastTs = performance.now();
    bfcmMap.raf = requestAnimationFrame(renderBfcmMapFrame);
  }
}

function stopBfcmMapEngine() {
  bfcmMap.running = false;
  if (bfcmMap.raf) {
    cancelAnimationFrame(bfcmMap.raf);
    bfcmMap.raf = 0;
  }
}

function bindBfcmMapEvents() {
  const canvas = document.getElementById('ark-bfcm-map');
  if (!canvas || canvas.dataset.bfcmBound) return;
  canvas.dataset.bfcmBound = '1';
  const tt = document.getElementById('bfcm-map-tooltip');

  const hitTestHub = (clientX, clientY) => {
    let best = null, bestDist = 24;
    for (const h of bfcmMap.cityHubs) {
      if (typeof h._sx !== 'number' || h._sx < 0) continue;
      const d = Math.hypot(clientX - h._sx, clientY - h._sy);
      if (d < bestDist) { bestDist = d; best = h; }
    }
    return best;
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (bfcmMap.zoomMode === 'in' || bfcmMap.zoomMode === 'out') return;
    bfcmMap.dragging = true;
    bfcmMap.dragMoved = false;
    bfcmMap.dragStartX = e.clientX; bfcmMap.dragStartY = e.clientY;
    bfcmMap.dragLastX = e.clientX; bfcmMap.dragLastY = e.clientY;
  });

  window.addEventListener('pointermove', (e) => {
    if (bfcmMap.dragging) {
      const dx = e.clientX - bfcmMap.dragLastX;
      const dy = e.clientY - bfcmMap.dragLastY;
      if (Math.hypot(e.clientX - bfcmMap.dragStartX, e.clientY - bfcmMap.dragStartY) > 4) bfcmMap.dragMoved = true;
      if (bfcmMap.zoomMode === 'locked') {
        bfcmMap.cityYaw += dx * 0.007;
        bfcmMap.cityPitch = Math.max(0.18, Math.min(1.05, bfcmMap.cityPitch + dy * 0.0045));
        bfcmMap.cityVelYaw = dx * 0.014;
      } else {
        bfcmMap.panLng = Math.max(-24, Math.min(24, bfcmMap.panLng - dx * 0.10));
        bfcmMap.velLng = -dx * 0.22;
      }
      bfcmMap.dragLastX = e.clientX; bfcmMap.dragLastY = e.clientY;
    }

    if (state.activeView !== 'home' || bfcmMap.zoomMode !== 'idle') {
      if (tt) tt.classList.add('hidden');
      return;
    }
    const overHero = e.target && e.target.closest && e.target.closest('.bfcm-hero-stage, .bfcm-nav');
    if (overHero) {
      bfcmMap.hoveredHub = null;
      canvas.style.cursor = 'default';
      if (tt) tt.classList.add('hidden');
      return;
    }

    const hub = hitTestHub(e.clientX, e.clientY);
    bfcmMap.hoveredHub = hub;
    canvas.style.cursor = hub ? 'pointer' : (bfcmMap.dragging ? 'grabbing' : 'grab');

    if (hub && tt) {
      document.getElementById('bfcm-tt-bairro').textContent = 'POLO AUDITADO · BRASIL';
      const dEl = document.getElementById('bfcm-tt-delta');
      dEl.textContent = `${hub.count} imóveis`;
      dEl.style.color = '#52B2FF';
      document.getElementById('bfcm-tt-title').textContent = hub.cidade;
      document.getElementById('bfcm-tt-price').textContent = `Média ${fmtBRL(hub.avgPm2)}/m²`;
      document.getElementById('bfcm-tt-pm2').textContent = 'Filtrar cards ↑';
      const tx = Math.min(window.innerWidth - 280, Math.max(16, e.clientX + 16));
      const ty = Math.min(window.innerHeight - 130, Math.max(70, e.clientY - 96));
      tt.style.left = tx + 'px'; tt.style.top = ty + 'px';
      tt.classList.remove('hidden');
    } else if (tt) {
      tt.classList.add('hidden');
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (!bfcmMap.dragging) return;
    const wasDrag = bfcmMap.dragMoved;
    bfcmMap.dragging = false;
    if (!wasDrag && state.activeView === 'home' && bfcmMap.zoomMode === 'idle') {
      const hub = hitTestHub(e.clientX, e.clientY);
      if (hub && typeof filterBfcmHomeCardsByCity === 'function') {
        if (tt) tt.classList.add('hidden');
        filterBfcmHomeCardsByCity(hub.cidade);
        showToast(`Mostrando imóveis em ${hub.cidade} (${hub.count})`);
      }
    }
  });
}

function setBfcmRightViewMode(mode) {
  bfcmMap.rightViewMode = mode || 'globe';
  const rightPanel = document.getElementById('stage-right-panel');
  const stageView = document.getElementById('analysis-stage-view');
  const layer = document.getElementById('ark-bfcm-map-layer');

  ['mapa', 'quadra', 'torre'].forEach(k => {
    const btn = document.getElementById('bfcm-rm-' + k);
    if (btn) btn.classList.toggle('active', (k === 'mapa' && bfcmMap.rightViewMode === 'globe') || k === bfcmMap.rightViewMode);
  });

  if (bfcmMap.rightViewMode === 'globe') {
    if (rightPanel) rightPanel.classList.remove('is-3d-active');
    if (stageView) stageView.classList.remove('is-3d-opaque');
    stopStaylineEngine();
    if (layer) { layer.classList.remove('is-hidden-stage', 'is-zooming'); layer.classList.add('is-stage-globe'); }
    if (!bfcmMap.cityScene && state.drawerEmp) {
      bfcmMap.cityScene = buildBfcmCityScene(state.drawerEmp);
      fetchRealOsmSilhouette(state.drawerEmp, bfcmMap.cityScene);
    }
    bfcmMap.zoomMode = 'locked';
    startBfcmMapEngine();
  } else {
    if (rightPanel) rightPanel.classList.add('is-3d-active');
    if (stageView) stageView.classList.add('is-3d-opaque');
    if (layer) { layer.classList.remove('is-stage-globe'); layer.classList.add('is-hidden-stage'); }
    stopBfcmMapEngine();
    if (bfcmMap.rightViewMode === 'quadra') {
      setStaylineRenderStyle('quadra');
    } else {
      setStaylineRenderStyle('draft');
      if (stayline.emp && !stayline.raf) {
        stayline.fromGlobe = false;
        stayline.awaitingHandoff = false;
        stayline.startTime = performance.now();
        stayline.raf = requestAnimationFrame(renderStaylineFrame);
      }
    }
  }
}

function zoomBfcmMapToProperty(empObj) {
  if (!empObj) return;
  const tt = document.getElementById('bfcm-map-tooltip');
  if (tt) tt.classList.add('hidden');
  closeBfcmDropdown();
  if (!bfcmMap.built) buildBfcmMapData();

  const ll = typeof resolvePropertyLatLng === 'function' ? resolvePropertyLatLng(empObj) : { lat: -23.6639, lng: -46.5383 };
  bfcmMap.targetLatDeg = ll.lat;
  bfcmMap.targetLngDeg = ll.lng;
  bfcmMap.zoomEmp = empObj;
  bfcmMap.cityScene = buildBfcmCityScene(empObj);
  fetchRealOsmSilhouette(empObj, bfcmMap.cityScene);
  bfcmMap.cityYaw = 0.62;
  bfcmMap.cityPitch = 0.44;
  bfcmMap.rightViewMode = 'globe';

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) {
    bfcmMap.zoomMode = 'locked';
    openStaylineStage(empObj, { layout: 'details', keepGlobeLive: true });
    revealStageEntrance();
    document.getElementById('url-home-view')?.classList.add('hidden');
    const layer = document.getElementById('ark-bfcm-map-layer');
    if (layer) { layer.classList.remove('is-hidden-stage', 'is-zooming'); layer.classList.add('is-stage-globe'); }
    startBfcmMapEngine();
    return;
  }

  bfcmMap.stageMounted = false;
  bfcmMap.zoomMode = 'in';
  bfcmMap.zoomStartTs = performance.now();

  const homeView = document.getElementById('url-home-view');
  if (homeView) homeView.classList.add('bfcm-exiting');
  const layer = document.getElementById('ark-bfcm-map-layer');
  if (layer) { layer.classList.remove('is-hidden-stage', 'is-stage-globe'); layer.classList.add('is-zooming'); }
  const zh = document.getElementById('bfcm-zoom-hud');
  if (zh) {
    document.getElementById('bfcm-zh-status').textContent = 'ORBITANDO BRASIL';
    document.getElementById('bfcm-zh-title').textContent = empObj.nome;
    zh.classList.remove('hidden');
  }
  startBfcmMapEngine();
}
