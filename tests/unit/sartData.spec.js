import {
  ALL_SART_TASKS,
  getSARTResponses,
  getSARTTaskDefinitions,
} from '@/ux/UserTest/utils/sartData'
import TaskAnswer from '@/ux/UserTest/models/TaskAnswer'

const scores = (value) => ({
  instability: value,
  complexity: value,
  variability: value,
  arousal: value,
  concentration: value,
  division: value,
  spareCapacity: value,
  informationQuantity: value,
  informationQuality: value,
  familiarity: value,
})

describe('SART results per task', () => {
  const userTasks = [
    { taskName: 'Search', taskType: 'sart' },
    { taskName: 'Notes', taskType: 'text-area' },
    { taskName: 'Checkout', taskType: 'sart' },
  ]
  const definitions = getSARTTaskDefinitions(userTasks)
  const rows = (answers, taskIndex) =>
    getSARTResponses(answers, definitions, taskIndex).map(
      ({ name, taskIndex: index, sartAnswers }) => [
        name,
        index,
        sartAnswers.instability,
      ],
    )

  const answers = {
    user1: {
      fullName: 'User 1',
      tasks: [
        { taskId: 0, sartAnswers: scores(2) },
        { taskId: 1, sartAnswers: scores(7) },
        { taskId: 2, sartAnswers: scores(6) },
      ],
    },
    user2: {
      fullName: '',
      tasks: { 0: { taskId: 0, sartAnswers: scores(3) } },
    },
  }

  it('returns one task, or every SART task for All tasks', () => {
    expect(rows(answers, 0)).toEqual([
      ['User 1', 0, 2],
      ['Participant 2', 0, 3],
    ])
    expect(rows(answers, 2)).toEqual([['User 1', 2, 6]])
    expect(rows(answers, ALL_SART_TASKS)).toEqual([
      ['User 1', 0, 2],
      ['User 1', 2, 6],
      ['Participant 2', 0, 3],
    ])
  })

  it('matches older answers saved without a taskId by task position', () => {
    const legacy = {
      user: { fullName: 'Legacy', tasks: { 2: { sartAnswers: scores(5) } } },
    }

    expect(rows(legacy, 0)).toEqual([])
    expect(rows(legacy, 2)).toEqual([['Legacy', 2, 5]])
  })

  it('ignores missing data and answers to tasks that no longer exist', () => {
    const broken = {
      empty: null,
      noTasks: { fullName: 'No tasks' },
      gaps: {
        fullName: 'Gaps',
        tasks: [null, null, { taskId: 2, sartAnswers: {} }],
      },
      deleted: {
        fullName: 'Deleted',
        tasks: { 9: { taskId: 9, sartAnswers: scores(5) } },
      },
    }

    expect(rows(broken, ALL_SART_TASKS)).toEqual([])
    expect(getSARTResponses(undefined, definitions)).toEqual([])
    expect(getSARTResponses(answers, getSARTTaskDefinitions(null))).toEqual([])
  })

  it('leaves out the neutral scores saved for a task that was not reached', () => {
    const saved = (data) => new TaskAnswer({ sartAnswers: {}, ...data })
    const inProgress = {
      user: {
        fullName: 'User',
        tasks: [
          saved({ taskId: 0, attempted: true, completed: true }).toFirestore(),
          saved({ taskId: 1 }).toFirestore(),
          saved({ taskId: 2 }).toFirestore(),
        ],
      },
    }

    expect(rows(inProgress, ALL_SART_TASKS)).toEqual([['User', 0, 4]])
  })
})
