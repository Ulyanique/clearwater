# GitHub: технические ориентиры для Clearwater

**Срез на 14 декабря 2026 · 22 репозитория.** Это отбор по задачам, не рейтинг по звёздам и не обещание охватить весь GitHub. Поиск через GitHub API: проверены метаданные, дерево и выбранный файл каждого проекта. Ссылки ведут на снимки исходников, не на плавающую ветку. Дата — создание репозитория, не дата релиза. Чужие проекты не запускались и не измерялись. Последняя колонка — предлагаемый эксперимент для нашего движка, не результат теста.

Отбор: применимость к водной сцене, доступность исходников, возможность изолировать алгоритм, стоимость проверки в браузере и лицензионный риск. **MIT/BSD** — метка репозитория по API; для каждого файла и ассета нужно отдельно проверить права, зависимости и атрибуцию. **— / NOASSERTION** — лицензия отсутствует или не определена однозначно: только изучение, не переносить файлы. Код, модели и текстуры не заимствованы.

## Пять первых экспериментов

1. **directed-ocean** — изолированный тест затухания волн по глубине в WebGL2. Сравнить шов рифа с текущим решателем и P95 на RTX.
2. **minamo** — цвет и глубина непрозрачной сцены до преломления. Проверить исчезновение двойного контура у полупогружённого камня и стоимость буфера.
3. **Aurelia** — единая функция рельефа для песка и размещения растительности. Два смежных участка, один seed, тест шва.
4. **PlayCanvas** — сравнить 100/1000 экземпляров геометрии с текущим подходом. Измерять затраты CPU, GPU и память, а не только число draw calls.
5. **WebGPU Samples + Three.js birds** — одна стая по одинаковым правилам на WebGL2 и в отдельном WebGPU-прототипе. Сравнить с простой CPU-сеткой соседей. Не мигрировать весь проект ради одного эффекта.


## Свежие браузерные игры · декабрь 2026

| Репозиторий и исходник | Создан | Лицензия | Что проверить в Clearwater |
|---|---|---|---|
| [Xzhisan/volt-4wd](https://github.com/Xzhisan/volt-4wd) · [`src/gl.js`](https://github.com/Xzhisan/volt-4wd/blob/6cfafb2dae62386fbc752a9d8f48fcb209d83398/src/gl.js) | 2026-12-14 | MIT | WebGL2, гонки. Посмотреть размещение объектов через `gl_InstanceID` и работу с повторяющимся декором островов. |
| [zhenzhenliu-propel/midnight-shift](https://github.com/zhenzhenliu-propel/midnight-shift) · [`src/atmosphere.js`](https://github.com/zhenzhenliu-propel/midnight-shift/blob/10b40f15045cc99db56a7cd3d78f21bb58ca0992/src/atmosphere.js) | 2026-12-14 | — | Ночная езда на WebGPU. Изучить отдельные функции дождя, ночного неба и отражений; проверить, как менять погоду без замены материалов мира. |
| [ammosu/aurelia-isle-of-light](https://github.com/ammosu/aurelia-isle-of-light) · [`src/island.js`](https://github.com/ammosu/aurelia-isle-of-light/blob/fe24eacd37dca054957f7e5ba35b9ccb099b0da5/src/island.js) | 2026-12-13 | MIT | Процедурный остров. Разделить высоты, построение сетки и запечённое затенение. Для тропиков заменить тропы на границы прилива. |
| [heldeneye/storm-passage](https://github.com/heldeneye/storm-passage) · [`src/ocean/wake.ts`](https://github.com/heldeneye/storm-passage/blob/d19e7d594603a177ae038a84e8d442b9b40ba220/src/ocean/wake.ts) | 2026-12-12 | MIT | Лодка в шторме. Разобрать локальную текстуру следа и время жизни возмущений. Проверить след за движущейся льдиной. |
| [vakovalskii/gliderx](https://github.com/vakovalskii/gliderx) · [`src/world/terrainWorker.js`](https://github.com/vakovalskii/gliderx/blob/53579cb4a94adbd3517ee878481e8d23c1295eac/src/world/terrainWorker.js) | 2026-12-08 | NOASSERTION | Полёт над водой. Сравнить генерацию участков ландшафта в Worker с нашим единственным графическим Worker; проверить устаревшие ответы. |
| [SunkenInTime/citadel-downhill](https://github.com/SunkenInTime/citadel-downhill) · [`src/render/objects/Mountains.ts`](https://github.com/SunkenInTime/citadel-downhill/blob/eac10b039b255996c5dc4af35e16dca5bf994e34/src/render/objects/Mountains.ts) | 2026-12-06 | MIT | Спуск в горах. Сравнить повторное использование дальнего горного массива с силуэтом в шейдере неба. Для фьорда проверить параллакс с воды. |

## Вода, волны и переход через поверхность

| Репозиторий и исходник | Создан | Лицензия | Что проверить в Clearwater |
|---|---|---|---|
| [directed-games/directed-ocean](https://github.com/directed-games/directed-ocean) · [`webgl.js`](https://github.com/directed-games/directed-ocean/blob/d667dafa296478fa00912642ff32e2e1ddb115b9/webgl.js) | 2026-11-30 | MIT | Три каскада, затухание у берега и история пены в WebGL2. Сначала проверить один дополнительный диапазон частот, не включать все каскады сразу. |
| [Noniv/web-ocean](https://github.com/Noniv/web-ocean) · [`js/wgsl/ocean.js`](https://github.com/Noniv/web-ocean/blob/a07c7fd522ef0a897601c114f927a49d93d95520/js/wgsl/ocean.js) | 2026-10-16 | MIT | WebGPU: переходы геометрического LOD и массивы текстур пены. Замерить стабильность горизонта при движении камеры. |
| [siliconjungle/inkwell-webgpu-water](https://github.com/siliconjungle/inkwell-webgpu-water) · [`src/lib/nearshore-reference.ts`](https://github.com/siliconjungle/inkwell-webgpu-water/blob/9b9a5ebfaf1600fee0a2e6c56da0720a54bfbcd2/src/lib/nearshore-reference.ts) | 2026-08-11 | MIT | Эталон мелководья: гидростатическая реконструкция и поток Русанова. Проверить неподвижный уровень на неоднородном дне и сохранение массы. |
| [kanaworksai-hue/minamo](https://github.com/kanaworksai-hue/minamo) · [`src/ocean/waterMaterial.js`](https://github.com/kanaworksai-hue/minamo/blob/8006c21fcddb91681b5234f6f616fe4f91a300fd/src/ocean/waterMaterial.js) | 2026-10-24 | MIT | Радиальная сетка, цвет фона и линейная глубина. Сверить преломление на границе воздуха и воды, не копировать TSL в GLSL. |
| [owenyuwono/poseidon](https://github.com/owenyuwono/poseidon) · [`src/ocean/OceanCascade.js`](https://github.com/owenyuwono/poseidon/blob/671053b812fcbffe8ecc4668eaa6ab7ffeb63287/src/ocean/OceanCascade.js) | 2026-06-09 | MIT | Разбиение спектра на непересекающиеся полосы. Проверить энергию склонов и отсутствие удвоенных волн. |
| [DeadInternetStudios/tiny-ocean](https://github.com/DeadInternetStudios/tiny-ocean) · [`src/full/ocean.frag`](https://github.com/DeadInternetStudios/tiny-ocean/blob/fc21171885f74999d6de26aebd02ce673b014f8f/src/full/ocean.frag) | 2026-12-10 | MIT | Компактный фрагментный шейдер океана. Сравнить стоимость дешёвого дальнего плана и качество силуэта волн в Safe. |
| [kikutadev/nagi-ocean](https://github.com/kikutadev/nagi-ocean) · [`index.html`](https://github.com/kikutadev/nagi-ocean/blob/0c01d2effe49feec96a5c00482945489c16bddec/index.html) | 2026-12-12 | — | Страница WebGL с навигацией по глубине. Изучать переходы камеры как визуальный ориентир, не использовать минифицированный бандл как библиотеку. |

## Острова, лёд и геометрия окружения

| Репозиторий и исходник | Создан | Лицензия | Что проверить в Clearwater |
|---|---|---|---|
| [2600th/web-ocean-3d](https://github.com/2600th/web-ocean-3d) · [`src/scene/islandDetail/beachrock.ts`](https://github.com/2600th/web-ocean-3d/blob/9a165f2f980700b00ad2863accb033c28c398ed4/src/scene/islandDetail/beachrock.ts) | 2026-07-31 | NOASSERTION | Процедурные прибрежные плиты и их отпечатки. Проверить общую маску видимой геометрии и препятствий для волн. |
| [playcanvas/engine](https://github.com/playcanvas/engine) · [`examples/src/examples/graphics/instancing-custom/example.mjs`](https://github.com/playcanvas/engine/blob/043d7d090855a1440e26a2a11ca7dda302cc820a/examples/src/examples/graphics/instancing-custom/example.mjs) | 2014-05-12 | MIT | Персональные данные инстансов и отдельные GLSL/WGSL-реализации. Сравнить передачу матрицы и компактных атрибутов пальм и кораллов. |
| [andreaisabelmontana/polar-club](https://github.com/andreaisabelmontana/polar-club) · [`iceberg.html`](https://github.com/andreaisabelmontana/polar-club/blob/bfa1dea45ca9f532cef29ef6189e1233ff35a208/iceberg.html) | 2026-06-10 | MIT | Игровая площадка на льдине. Изучить ограничение движения по верхней поверхности. Не считать образцом оптики льда. |
| [jijisduty/jokulsarlon](https://github.com/jijisduty/jokulsarlon) · [`src/script.js`](https://github.com/jijisduty/jokulsarlon/blob/e087ca0fef3880b8c55f9796fbb8b8c7c7322aef/src/script.js) | 2024-01-05 | — | Сцена с водой, GLTF и рельефом. Отдельно оценить форму горизонта и границу воды с ледниковым ландшафтом; не переносить модели. |
| [ne-he/iceberg](https://github.com/ne-he/iceberg) · [`src/Glacier.jsx`](https://github.com/ne-he/iceberg/blob/87c1ee7d52740166f46e38d5df5fb71042c48d6d/src/Glacier.jsx) | 2026-07-10 | — | Ледяные стены, течения и каустика при погружении. Сравнить глубинное затухание с текущим подводным режимом. Это не физическая модель айсберга. |

## Подводная жизнь и движение групп

| Репозиторий и исходник | Создан | Лицензия | Что проверить в Clearwater |
|---|---|---|---|
| [webgpu/webgpu-samples](https://github.com/webgpu/webgpu-samples) · [`sample/computeBoids/updateSprites.wgsl`](https://github.com/webgpu/webgpu-samples/blob/e040ec1a20dbbe01afed30c812e825b2639cfe5b/sample/computeBoids/updateSprites.wgsl) | 2019-03-25 | BSD-3-Clause | Два буфера позиции и скорости, три правила стаи. Базовый проверочный пример на WGSL, не готовая масштабируемая экосистема. |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) · [`examples/webgl_gpgpu_birds.html`](https://github.com/mrdoob/three.js/blob/d849e5cf9e21939bdf2a368e8fd4450956d59c50/examples/webgl_gpgpu_birds.html) | 2010-03-23 | MIT | WebGL GPGPU: разнести расчёт движения группы и анимацию отдельных рыб. Сравнить CPU и GPU на небольших стаях. |
| [WebGLSamples/WebGLSamples.github.io](https://github.com/WebGLSamples/WebGLSamples.github.io) · [`aquarium/aquarium.js`](https://github.com/WebGLSamples/WebGLSamples.github.io/blob/9e850daf93e3276c618ae4cda9daa38b1ff8d147/aquarium/aquarium.js) | 2014-11-12 | NOASSERTION | Аквариум: наблюдать организацию отрисовки рыб и декора, проверять окклюзию и число переключений программ. |
| [KayalaDurgaEswar/abyss-3d-website](https://github.com/KayalaDurgaEswar/abyss-3d-website) · [`src/gl/fish.js`](https://github.com/KayalaDurgaEswar/abyss-3d-website/blob/62395515af6ec860e6a6346ec7c3d72402fbde95/src/gl/fish.js) | 2026-12-14 | — | Свежая демонстрация GPU-рыб, движения в потоке и реакции на возмущение. Проверить малую стаю без чтения позиций обратно на CPU; заявленные масштабы не принимать за бенчмарк. |

## Как обновлять обзор

Раз в месяц смещать окно `created:` и отдельно проверять `pushed:` для зрелых проектов. Не считать свежий форк новой технологией. Примеры воспроизводимых запросов (результаты поиска меняются):

```sh
gh search repos 'webgl game created:2026-12-01..2026-12-14 fork:false archived:false' --sort stars --limit 50
gh search repos 'webgpu game created:2026-12-01..2026-12-14 fork:false archived:false' --sort updated --limit 50
gh search repos 'ocean fft webgl fork:false' --sort stars --limit 30
gh search repos 'underwater fish threejs fork:false' --sort updated --limit 30
gh search repos 'iceberg three.js fork:false' --sort updated --limit 30
```

Для нового кандидата фиксировать SHA, конкретный файл, ограничения лицензии, роль в [дорожной карте](../ROADMAP.md) и минимальный эксперимент. Перед зависимостью — проверить архивность, поддержку, сборку в изоляции и стоимость в размере автономной страницы. Для льда пока нет проверенного здесь комплексного решения оптики, плавучести и подводной геометрии: это отдельная исследовательская задача.
