import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import CatalogFilters from '../CatalogFilters.vue'

it('transmet la recherche et les filtres sélectionnés au catalogue', async () => {
  const wrapper = mount(CatalogFilters, {
    props: { search: '', genre: 'Tous', genres: ['Tous', 'Drame'] },
  })

  await wrapper.get('input[type="search"]').setValue('Interstellar')
  await wrapper.findAll('[aria-label="Genres"] button')[1].trigger('click')
  await wrapper.findAll('[aria-label="Type de contenu"] button')[2].trigger('click')

  expect(wrapper.emitted('update:search')).toEqual([['Interstellar']])
  expect(wrapper.emitted('update:genre')).toEqual([['Drame']])
  expect(wrapper.emitted('update:type')).toEqual([['series']])
  wrapper.unmount()
})
