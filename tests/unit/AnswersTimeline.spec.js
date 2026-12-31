import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import AnswersTimeline from '@/ux/UserTest/components/answers/AnswersTimeline.vue'

jest.mock('chartjs-adapter-date-fns', () => ({}))
jest.mock('vue-chartjs', () => ({
  Line: { name: 'Line', props: ['data'], template: '<div />' },
}))

const slot = { template: '<div><slot /></div>' }
const mountTimeline = (taskAnswers, showExport = true) =>
  mount(AnswersTimeline, {
    props: { taskAnswers, showExport },
    global: {
      plugins: [
        createI18n({
          legacy: false,
          locale: 'en',
          messages: { en: {} },
          missingWarn: false,
          fallbackWarn: false,
        }),
      ],
      stubs: {
        'v-card': slot,
        'v-menu': slot,
        'v-list': slot,
        'v-list-item': {
          template: '<button class="export"><slot /></button>',
        },
        'v-list-item-title': slot,
        'v-icon': true,
        'v-btn': true,
      },
    },
  })

const OriginalURL = global.URL
const createObjectURL = jest.fn()
const revokeObjectURL = jest.fn()

beforeEach(() => {
  createObjectURL.mockReturnValue('blob:timeline')
  global.URL = class extends OriginalURL {
    static createObjectURL = createObjectURL
    static revokeObjectURL = revokeObjectURL
  }
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(() => {
  global.URL = OriginalURL
  jest.restoreAllMocks()
})

function readBlob(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsText(blob)
  })
}

describe('AnswersTimeline', () => {
  it('downloads the same local dates and counts as the chart, including older results', async () => {
    const wrapper = mountTimeline([
      { lastUpdate: new Date(2026, 5, 17, 0, 10).toISOString() },
      { lastUpdate: new Date(2026, 1, 1).getTime() },
      { lastUpdate: new Date(2026, 5, 17, 23, 59, 59).toISOString() },
      { lastUpdate: new Date(2026, 5, 18).toISOString() },
      { lastUpdate: 'invalid' },
      {},
    ])
    const line = wrapper.findComponent({ name: 'Line' })
    expect(line.props('data').labels).toEqual([
      '02/01/2026',
      '06/17/2026',
      '06/18/2026',
    ])
    expect(line.props('data').datasets[0].data).toEqual([1, 2, 1])

    await wrapper.get('button.export').trigger('click')
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const [blob] = createObjectURL.mock.calls[0]
    await expect(readBlob(blob)).resolves.toBe(
      'Date,Number of Answers\n2026-02-01,1\n2026-06-17,2\n2026-06-18,1',
    )
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:timeline')
    wrapper.unmount()
  })

  it('plots a late evening answer on the viewer day, not the UTC day', () => {
    const inUtcMinus3 = (getter) =>
      function () {
        return new Date(this.getTime() - 3 * 60 * 60 * 1000)[getter]()
      }
    for (const part of ['FullYear', 'Month', 'Date']) {
      jest
        .spyOn(Date.prototype, `get${part}`)
        .mockImplementation(inUtcMinus3(`getUTC${part}`))
    }

    const wrapper = mountTimeline([
      { lastUpdate: Date.parse('2026-12-02T22:30:00-03:00') },
    ])
    const line = wrapper.findComponent({ name: 'Line' })
    expect(line.props('data').labels).toEqual(['12/02/2026'])
    wrapper.unmount()
  })

  it('plots answers stored with a Firestore timestamp', () => {
    const date = new Date(2026, 11, 2, 12)
    const seconds = date.getTime() / 1000
    const wrapper = mountTimeline([
      { lastUpdate: { seconds, nanoseconds: 0 } },
      { lastUpdate: { toDate: () => date } },
      { lastUpdate: null },
    ])
    const line = wrapper.findComponent({ name: 'Line' })
    expect(line.props('data').labels).toEqual(['12/02/2026'])
    expect(line.props('data').datasets[0].data).toEqual([2])
    wrapper.unmount()
  })

  it('does not offer a download when there are no plottable dates', async () => {
    const wrapper = mountTimeline([{ lastUpdate: 'invalid' }, {}])
    expect(wrapper.find('button.export').exists()).toBe(false)
    await wrapper.setProps({
      taskAnswers: [{ lastUpdate: '2026-06-17T12:00:00Z' }],
    })
    await flushPromises()
    expect(wrapper.find('button.export').exists()).toBe(true)
    wrapper.unmount()
  })

  it('keeps the Card Sorting opt-out', () => {
    const wrapper = mountTimeline(
      [{ lastUpdate: '2026-06-17T12:00:00Z' }],
      false,
    )
    expect(wrapper.find('button.export').exists()).toBe(false)
    wrapper.unmount()
  })
})
