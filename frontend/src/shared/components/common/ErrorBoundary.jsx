import React from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Button } from '@astryxdesign/core/Button'

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null, errorInfo: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo)
    this.setState({ errorInfo })
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null })
    if (this.props.onReset) {
      this.props.onReset()
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback
      }

      return (
        <VStack
          gap={4}
          padding={6}
          className="my-4 rounded-lg border border-danger/20 bg-danger/10 text-foreground"
        >
          <HStack gap={3}>
            <HStack
              gap={0}
              hAlign="center"
              vAlign="center"
              className="h-10 w-10 flex-shrink-0 rounded-lg bg-danger/20 text-danger"
            >
              <AlertTriangle size={20} aria-hidden="true" />
            </HStack>
            <VStack gap={0} className="min-w-0">
              <Heading level={3} className="font-editorial text-base text-danger">
                {this.props.title || 'Component Rendering Error'}
              </Heading>
              <Text type="supporting">An unexpected error occurred while rendering this section.</Text>
            </VStack>
          </HStack>

          <VStack gap={0} padding={3} className="overflow-x-auto rounded-lg bg-surface-secondary font-mono text-xs text-danger">
            {this.state.error?.toString() || 'Unknown error'}
          </VStack>

          <Button
            label="Retry Section"
            icon={<RefreshCw size={14} aria-hidden="true" />}
            variant="primary"
            size="sm"
            onClick={this.handleReset}
          />
        </VStack>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
