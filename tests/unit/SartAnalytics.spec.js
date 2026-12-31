import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { Chart } from 'chart.js'
import { useStore } from 'vuex'
import { useI18n } from 'vue-i18n'
import SartAnalytics from '@/ux/UserTest/components/UnmoderatedTestAnalytics/SartAnalytics.vue'

jest.mock('vuex', () => ({
  useStore: jest.fn(),
}))

jest.mock('vue-i18n', () => ({
  useI18n: jest.fn(),
}))

jest.mock('chart.js', () => ({
  Chart: Object.assign(jest.fn(), { register: jest.fn() }),
  RadialLinearScale: {},
  PointElement: {},
  LineElement: {},
  Filler: {},
  Tooltip: {},
  Legend: {},
  RadarController: {},
}))

const scores = (demand, supply, understanding) => ({
  instability: demand,
  complexity: demand,
  variability: demand,
  arousal: supply,
  concentration: supply,
  division: supply,
  spareCapacity: supply,
  informationQuantity: understanding,
  informationQuality: understanding,
  familiarity: understanding,
})

const SEARCH = { taskName: 'Search', taskType: 'sart' }
const NOTES = { taskName: 'Notes', taskType: 'text-area' }
const CHECKOUT = { taskName: 'Checkout', taskType: 'sart' }
const FILTER = '[data-testid="sart-task-filter"]'
const COMPARISON = '[data-testid="sart-task-comparison"]'
const NO_ANSWERS = '[data-testid="sart-no-answers"]'

const TableStub = { props: ['headers', 'items'], template: '<div />' }

const twoTaskAnswers = () => ({
  ana: {
    fullName: 'Ana',
    tasks: [
      { taskId: 0, sartAnswers: scores(1, 6, 7) },
      { taskId: 1 },
      { taskId: 2, sartAnswers: scores(7, 2, 1) },
    ],
  },
  ben: {
    fullName: 'Ben',
    tasks: [{ taskId: 0, sartAnswers: scores(1, 6, 7) }],
  },
})

describe('SartAnalytics', () => {
  let getters
  let charts
  let wrapper

  const mountWith = async (userTasks, visibleUserAnswers) => {
    getters = reactive({
      test: { testStructure: { userTasks } },
      visibleUserAnswers,
    })
    useStore.mockReturnValue({ getters })
    useI18n.mockReturnValue({ t: (key) => key })
    wrapper = mount(SartAnalytics, {
      global: {
        mocks: { $t: (key) => key },
        stubs: { 'v-data-table': TableStub },
      },
    })
    await flush()
  }
  const flush = async () => {
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
  }
  const select = async (value) => {
    wrapper.vm.selectedTaskIndex = value
    await flush()
  }
  const table = () => wrapper.findComponent(TableStub)
  const shownChart = () => charts.at(-1)

  beforeEach(() => {
    charts = []
    HTMLCanvasElement.prototype.getContext.mockReturnValue({})
    Chart.mockImplementation(function (ctx, config) {
      this.data = config.data
      this.destroy = jest.fn()
      charts.push(this)
    })
  })

  afterEach(() => wrapper.unmount())

  it('shows the results of the selected task only', async () => {
    await mountWith([SEARCH, NOTES, CHECKOUT], twoTaskAnswers())
    expect(table().props('items')).toHaveLength(3)

    await select(2)

    expect(wrapper.find('.text-h2').text()).toBe('-10.0')
    expect(wrapper.vm.analytics.dimensionAverages.instability).toBe(7)
    expect(shownChart().data.datasets[0].data).toEqual([
      7, 7, 7, 2, 2, 2, 2, 1, 1, 1,
    ])
    expect(table().props('items')).toMatchObject([
      { name: 'Ana', taskName: 'Checkout', saScore: -10 },
    ])

    await select(0)

    expect(wrapper.find('.text-h2').text()).toBe('42.0')
    expect(table().props('items')).toHaveLength(2)
  })

  it('offers every SART task and names the ones without a title', async () => {
    await mountWith([SEARCH, NOTES, { taskType: 'sart' }], twoTaskAnswers())

    expect(wrapper.find(FILTER).exists()).toBe(true)
    expect(wrapper.vm.taskFilterOptions).toEqual([
      { title: 'analytics.sart.allTasks', value: 'all' },
      { title: 'Search', value: 0 },
      { title: 'analytics.sart.taskFallback', value: 2 },
    ])
  })

  it('compares the tasks and labels the table rows only for All tasks', async () => {
    const PAY = { taskName: 'Pay', taskType: 'sart' }
    await mountWith([SEARCH, NOTES, CHECKOUT, PAY], twoTaskAnswers())

    const cells = wrapper
      .findAll(`${COMPARISON} tbody tr`)
      .map((row) => row.findAll('td').map((cell) => cell.text()))
    expect(cells).toEqual([
      ['Search', '2', '3.0', '24.0', '21.0', '42.0'],
      ['Checkout', '1', '21.0', '8.0', '3.0', '-10.0'],
      ['Pay', '0', '-', '-', '-', '-'],
    ])
    expect(table().props('headers')[0].key).toBe('taskName')

    await select(0)

    expect(wrapper.find(COMPARISON).exists()).toBe(false)
    expect(table().props('headers')[0].key).toBe('user')
  })

  it('keeps the page as it was for a study with one SART task', async () => {
    await mountWith([SEARCH, NOTES], twoTaskAnswers())

    expect(wrapper.find(FILTER).exists()).toBe(false)
    expect(wrapper.find(COMPARISON).exists()).toBe(false)
    expect(table().props('headers')[0].key).toBe('user')
    expect(table().props('items')).toHaveLength(2)
  })

  it('says so when the selected task has no answers', async () => {
    const answers = twoTaskAnswers()
    delete answers.ana
    await mountWith([SEARCH, NOTES, CHECKOUT], answers)
    expect(wrapper.find(NO_ANSWERS).exists()).toBe(false)

    await select(2)

    expect(wrapper.find(NO_ANSWERS).exists()).toBe(true)
    expect(table().props('items')).toEqual([])
    expect(shownChart().data.datasets[0].data).toEqual(Array(10).fill(0))
  })

  it('follows a renamed task and returns to All tasks when it is deleted', async () => {
    await mountWith([SEARCH, NOTES, CHECKOUT], twoTaskAnswers())
    await select(2)

    getters.test = {
      testStructure: {
        userTasks: [SEARCH, NOTES, { ...CHECKOUT, taskName: 'Payment' }],
      },
    }
    await flush()
    expect(table().props('items')).toMatchObject([{ taskName: 'Payment' }])

    getters.test = { testStructure: { userTasks: [SEARCH, NOTES] } }
    await flush()
    expect(wrapper.vm.activeTaskIndex).toBe('all')
    expect(table().props('items')).toHaveLength(2)
  })

  it('drops a session from the selected task when it is hidden', async () => {
    await mountWith([SEARCH, NOTES, CHECKOUT], twoTaskAnswers())
    await select(0)

    getters.visibleUserAnswers = { ben: twoTaskAnswers().ben }
    await flush()

    expect(table().props('items')).toMatchObject([{ name: 'Ben' }])
  })

  it('closes an open response when the task changes', async () => {
    await mountWith([SEARCH, NOTES, CHECKOUT], twoTaskAnswers())
    wrapper.vm.openDetailsModal(wrapper.vm.analytics.responses[0])

    await select(2)

    expect(wrapper.vm.detailsModal).toBe(false)
    expect(wrapper.vm.selectedResponse).toBeNull()
  })

  it('keeps a single live chart and destroys it with the page', async () => {
    await mountWith([SEARCH, NOTES, CHECKOUT], twoTaskAnswers())
    await select(0)
    await select(2)

    const live = () =>
      charts.filter(({ destroy }) => destroy.mock.calls.length === 0)
    expect(live()).toEqual([shownChart()])

    wrapper.unmount()
    expect(live()).toEqual([])
  })
})
