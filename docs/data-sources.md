# Veri kaynakları ve kullanım koşulları

GhostBuilding yalnız resmî, belgelenmiş uçları kullanır. Her istek projeyi tanıtan sabit bir
User-Agent taşır (`GhostBuilding/0.2 (+https://github.com/Scryne/GhostBuilding)`); sahte tarayıcı
kimliği, Referer ya da kota aşma yoktur. Atıflar arayüzde her karonun ve altlığın yanında gösterilir.

| Kaynak | Uç | Kullanım | Koşul |
|---|---|---|---|
| Esri World Imagery | `server.arcgisonline.com/.../World_Imagery/MapServer/tile` | Analiz karosu, altlık | Atıf: "Esri, Maxar, Earthstar Geographics, and the GIS User Community" |
| Esri Wayback | `waybackconfig.json` + sürüm karoları | Bulgu sayfasındaki zaman şeridi (kanıt, puana katılmaz) | Esri atfı |
| MapTiler Satellite | `api.maptiler.com/tiles/satellite-v2` | Analiz karosu, altlık | `MAPTILER_API_KEY`; anahtarı alan adınıza kısıtlayın; atıf "© MapTiler" |
| IGN Géoplateforme | `data.geopf.fr` WMTS ortofoto | Fransa'da üçüncü kaynak, altlık | Licence Ouverte Etalab 2.0, anahtarsız |
| OpenFreeMap | `tiles.openfreemap.org` vektör karoları | Yol, su, sınır ve yer adları. Düşerse harita kabartmayla çalışır | © OpenMapTiles, veri © OpenStreetMap contributors; anahtarsız |
| AWS Terrain Tiles | Çalışırken istek yok: `frontend/scripts/kabartma.py` bir kez indirip `frontend/public/kabartma`'yı üretti | Kabartma zemin | Atıf: SRTM, GMTED2010, ETOPO1, EU-DEM |
| OpenStreetMap Overpass | `overpass-api.de` | Bina verisi (yalnız bina dedektörü açıksa) | ODbL |
| OpenStreetMap Nominatim | `nominatim.openstreetmap.org` | Yer adı arama; önbellekli, sunucu başına saniyede en çok bir istek | ODbL, atıf sonuç listesinde |
| Microsoft Global ML Building Footprints | açık veri dosyaları | Bulgu sayfasındaki bağımsız tanık (kanıt, puana katılmaz) | ODbL |

## Neden Google, Bing ve Yandex yok

İlk sürüm bu sağlayıcıların resmî olmayan karo uçlarını rastgele User-Agent'larla çekiyordu. Bu,
sağlayıcıların kullanım koşullarına ve OSM karo politikasına aykırıdır; herkese açık bir repoda
savunulamaz. Resmî API'leri toplu karo indirmeye ve görüntüyü analiz için saklamaya izin vermediğinden
kaldırıldılar.

## Önbellek

Karolar Redis'te kısa süre önbelleğe alınır. Bulgu görselleri (kanıt karoları) yalnız eşiği geçen
konumlar için saklanır ve kaynak atfıyla gösterilir.
