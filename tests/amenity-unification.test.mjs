import { test } from 'node:test';
import assert from 'node:assert/strict';
import { propertyAmenities, roomAmenities, displayAmenityLabel } from '../app/search/types.ts';
import { AMENITIES } from '../types/listing.ts';
import { amenitiesToTags, amenitiesFromTags } from '../lib/listing-storage.ts';
import { checkRoomForm, readRooms } from '../lib/validation/listing.ts';
import { editorReducer, initEditorState, hasRoomEdits } from '../app/listings/_components/editor-state.ts';
import { groupRoomRows, planRoomChanges, roomAmenitiesFromTags, mergeRoomAmenityTags } from '../lib/listing-rooms.ts';
import { commonRoomAmenities, propertyWideOffers, roomOnlyAmenities } from '../lib/stay-filters.ts';

test('search options stay the same; the editor matches visible labels', async () => {
  assert.deepEqual(propertyAmenities, ['Washer & Dryer','Parking','EV Charging','Free Meals','Pool','Gym','Gift Shops','Cribs']);
  assert.deepEqual(roomAmenities, ['ADA Compliant','Kitchen','Free Wi-Fi','Housekeeping']);
  assert.equal(displayAmenityLabel('Gym'), 'Fitness center');
  assert.equal(displayAmenityLabel('ADA Compliant'), 'Accessible');
  const { AMENITY_LABELS } = await import('../lib/listing-display.ts');
  assert.equal(AMENITY_LABELS.fitness_center,'Fitness center');
  assert.equal(AMENITY_LABELS.wifi,'Free Wi-Fi');
  assert.deepEqual(amenitiesToTags(['fitness_center','wifi']), ['Free Wi-Fi','Gym']);
  assert.deepEqual(amenitiesFromTags(['Fitness center','Wi-Fi']), ['wifi','fitness_center']);
});

test('new room forms cannot add room amenities; existing room tags survive ordinary edits', () => {
  let state = initEditorState({ tab: 'rooms' });
  state = editorReducer(state, { type: 'openRoom' });
  assert.equal(hasRoomEdits(state), false);
  assert.deepEqual(state.roomEditor.form.amenities, []);
  assert.equal(Reflect.has(state.roomEditor.form, 'roomType'), true);
  state = editorReducer(state, { type: 'editRoom', field: 'roomType', value: 'Ocean King' });
  assert.equal(hasRoomEdits(state), true);
  assert.deepEqual(state.roomEditor.form.amenities, []);
  const newRoom = checkRoomForm({ ...state.roomEditor.form,
    bedConfiguration: '1 King bed', maxGuests: '2', roomCount: '2', nightlyRate: '199' });
  assert.deepEqual(newRoom.errors, {});
  assert.deepEqual(newRoom.room.amenities, []);

  const existing = { id: 'r1', roomType: 'King', bedConfiguration: '1 King bed',
    maxGuests: 2, roomCount: 1, nightlyRateCents: 19900, description: '',
    amenities: ['ADA Compliant', 'Free Wi-Fi'] };
  state = initEditorState({ tab: 'rooms', listing: {
    id: 'l1', ownerId: 'o1', name: 'Hotel', propertyType: 'hotel', streetAddress: '123 Main',
    city: 'City', region: 'CA', postalCode: '95101', country: 'US', description: '',
    amenities: [], photos: [], rooms: [existing],
  } });
  state = editorReducer(state, { type: 'openRoom', room: existing });
  assert.deepEqual(state.roomEditor.form.amenities, existing.amenities);
  state = editorReducer(state, { type: 'editRoom', field: 'nightlyRate', value: '205' });
  assert.deepEqual(state.roomEditor.form.amenities, existing.amenities);
  const edited = checkRoomForm(state.roomEditor.form);
  assert.deepEqual(edited.errors, {});
  assert.deepEqual(edited.room.amenities, existing.amenities);
  const changedRoom = { id: existing.id, ...edited.room };
  assert.deepEqual(readRooms([changedRoom])[0].amenities, existing.amenities);
  state = editorReducer(state, { type: 'saveRoom', room: changedRoom });
  assert.deepEqual(state.draft.rooms[0].amenities, existing.amenities);
});

test('owner editor has no room-amenity input or toggle, but preview still renders existing tags', async () => {
  const { readFile } = await import('node:fs/promises');
  const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
  const [roomForm, panel, editor, reducer, preview] = await Promise.all([
    read('../app/listings/_components/RoomForm.tsx'),
    read('../app/listings/_components/RoomsPanel.tsx'),
    read('../app/listings/_components/PropertyEditor.tsx'),
    read('../app/listings/_components/editor-state.ts'),
    read('../app/listings/_components/ListingPreview.tsx'),
  ]);
  assert.doesNotMatch(roomForm, /Room-specific amenities|room-amenity-|onToggleAmenity|ROOM_AMENITIES/);
  assert.doesNotMatch(panel + editor + reducer, /toggleRoomAmenity|onToggleAmenity/);
  assert.match(preview, /propertyWideOffers/);
  assert.match(preview, /roomOnlyAmenities/);
});

test('rooms with different amenities do not collapse together; saving edits preserves room IDs', () => {
 const row = (id,tags) => ({id,hotel_id:'h',room_type:'King',price_per_night:189,capacity:2,num_beds:1,bed_size:'King',tags,created_at:'2026-01-01'});
 const rows = [row('a',['Microwave']), row('b',['Refrigerator']), row('c',['Microwave'])];
 const groups = groupRoomRows(rows);
 assert.equal(groups.length,2);
 assert.equal(groups[0].room.roomCount,2);
 assert.deepEqual(groups[0].room.amenities,['Microwave']);
 assert.deepEqual(groups[1].room.amenities,['Refrigerator']);
 const edited = groups.map(g => g.room);
 edited[0] = {...edited[0], amenities:['Microwave','Roll-in shower']};
 const changes = planRoomChanges(rows,edited);
 assert.equal(changes.update.length,1);
 assert.deepEqual(changes.update[0].ids,['a','c']);
 assert.deepEqual(changes.update[0].tags,['Microwave','Roll-in shower']);
 assert.deepEqual(changes.insert,[]);
 assert.deepEqual(changes.remove,[]);
});

test('old unrelated room tags remain and only edited known features change', () => {
 assert.deepEqual(roomAmenitiesFromTags(['ADA Compliant','Kitchen / Kitchenette']),['Kitchen','ADA Compliant']);
 assert.deepEqual(mergeRoomAmenityTags(['Pool','Microwave'],['Refrigerator']),['Pool','Refrigerator']);
});

test('amenities common to every room show only in the property section', () => {
 const rooms = [['Free Wi-Fi','Housekeeping','Microwave'], ['Free Wi-Fi','Housekeeping','Refrigerator']];
 assert.deepEqual(commonRoomAmenities(rooms),['Free Wi-Fi','Housekeeping']);
 const property = propertyWideOffers(['Parking'],rooms).map(o => o.label);
 assert.deepEqual(roomOnlyAmenities(rooms[0],property),['Microwave']);
 assert.deepEqual(roomOnlyAmenities(rooms[1],property),['Refrigerator']);
});
